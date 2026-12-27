from typing import Any, Dict, Optional

from fastapi import APIRouter, BackgroundTasks, Body, Depends, HTTPException
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

import src.inbounds.service as service
import src.hosts.service as host_service
from src.inbounds import accounts, switch
from src.inbounds.keys import NO_LINK_TYPES
from src.admins.schemas import Admin
from src.database import get_db
from src.inbounds.schemas import (
    ACCOUNTS_OFF_PENDING,
    InboundLinkCreate,
    InboundLinkResponse,
    InboundsResponse,
    InboundModify,
    InboundResponse,
    PinnedLink,
    SwitchPreviews,
    SwitchRequest,
)
from src.inbounds.models import Inbound, InboundLink
from src.inbounds.writer import NO_LINKS

router = APIRouter()

NEEDS_ADDRESS = (
    "This inbound listens only on its own server. Enter the address and port "
    "that customers use, or do not show the link."
)
HOST_FIXED = "An inbound cannot move to another host. Add it on that host instead."
KEY_FIXED = (
    "The x-ui id can change only while the inbound is missing or has another type "
    "in x-ui, or was not read yet."
)
LINK_CHANGED = "This link was switched to x-ui meanwhile. Open it again."
SHARED_ACCOUNT = (
    "Everybody uses the same account on this inbound. Elora cannot count its traffic, "
    "and someone who saved the link can go on using it after their service has ended."
)


def _confirmed(
    db_inbound: Inbound,
    link: service.LinkSchema,
    confirm_shared: bool,
    db_link: Optional[InboundLink] = None,
) -> bool:
    """True when this shows the shared account for the first time. Raises the question
    to the admin without `confirm_shared`. `db_link`: the locked row, as a job may have
    hidden it."""
    if not service.shows_shared_account(db_inbound, link):
        return False
    if db_link and db_link.inbound_id == db_inbound.id and db_link.enable:
        return False
    if not confirm_shared:
        raise accounts.refused("shared_account", SHARED_ACCOUNT)
    return True


@router.put("/inbounds/{inbound_id}", tags=["Inbound"], response_model=InboundResponse)
def modify_inbound(
    inbound_id: int,
    inbound: InboundModify,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    admin: Admin = Depends(Admin.get_owner),
):
    db_inbound = service.get_inbound(db, inbound_id, lock=True)
    if not db_inbound:
        raise HTTPException(status_code=404, detail="Inbound not found")

    if inbound.host_id != db_inbound.host_id:
        raise HTTPException(status_code=409, detail=HOST_FIXED)
    if inbound.key != db_inbound.key and db_inbound.x_ui_state in ("ok", "off"):
        raise HTTPException(status_code=409, detail=KEY_FIXED)

    try:
        db_inbound = service.update_inbound(
            db=db, db_inbound=db_inbound, modify=inbound
        )
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Inbound already exists")

    if db_inbound.accounts_off == ACCOUNTS_OFF_PENDING:
        accounts.turn_off_after(background_tasks, db, db_inbound.host_id)
    return db_inbound


@router.get("/inbounds/{inbound_id}", tags=["Inbound"], response_model=InboundResponse)
def get_inbound(
    inbound_id: int,
    db: Session = Depends(get_db),
    admin: Admin = Depends(Admin.get_owner),
):
    db_inbound = service.get_inbound(db, inbound_id)
    if not db_inbound:
        raise HTTPException(status_code=404, detail="Inbound not found")

    return db_inbound


@router.delete("/inbounds/{inbound_id}", tags=["Inbound"])
def delete_inbound(
    inbound_id: int,
    elora_only: bool = False,
    db: Session = Depends(get_db),
    admin: Admin = Depends(Admin.get_owner),
):
    """`elora_only` leaves the accounts on the server."""
    db_inbound = service.get_inbound(db, inbound_id)
    if not db_inbound:
        raise HTTPException(status_code=404, detail="Inbound not found")

    host_id = db_inbound.host_id
    with accounts.locked(db, host_id) as removal:
        if not elora_only:
            accounts.delete_on_server(db, host_id, removal, [inbound_id])
        db_inbound = service.get_inbound(db, inbound_id, lock=True)
        if not db_inbound:  # deleted meanwhile
            raise HTTPException(status_code=404, detail="Inbound not found")
        service.remove_inbound(db, db_inbound, elora_only)
        db.commit()
    return {}


@router.get("/inbounds/", tags=["Inbound"], response_model=InboundsResponse)
def get_inbounds(
    offset: int = None,
    limit: int = None,
    sort: str = None,
    enable: int = -1,
    host_id: int = 0,
    q: str = None,
    db: Session = Depends(get_db),
    admin: Admin = Depends(Admin.get_owner),
):
    if sort is not None:
        opts = sort.strip(",").split(",")
        sort = []
        for opt in opts:
            try:
                sort.append(service.InboundSortingOptions[opt])
            except KeyError:
                raise HTTPException(
                    status_code=400, detail=f'"{opt}" is not a valid sort option'
                )

    inbounds, count = service.get_inbounds(
        db=db,
        offset=offset,
        limit=limit,
        enable=enable,
        q=q,
        sort=sort,
        host_id=host_id,
    )

    return {"inbounds": inbounds, "total": count}


@router.post("/inbound-links/", response_model=InboundLinkResponse)
def add_link(
    link: InboundLinkCreate,
    confirm_shared: bool = False,
    db: Session = Depends(get_db),
    admin: Admin = Depends(Admin.get_owner),
):
    db_inbound = service.get_inbound_for_link(db, link.inbound_id)
    if not db_inbound:
        raise HTTPException(status_code=404, detail="Inbound not found")
    if db_inbound.protocol in NO_LINK_TYPES:
        raise HTTPException(status_code=400, detail=NO_LINKS)
    if service.needs_address(db_inbound, link):
        raise HTTPException(status_code=400, detail=NEEDS_ADDRESS)

    confirmed = _confirmed(db_inbound, link, confirm_shared)
    return service.create_link(db, link, confirmed=confirmed)


@router.get("/inbound-links/switch", response_model=SwitchPreviews)
def preview_switch(
    link_id: Optional[int] = None,
    host_id: Optional[int] = None,
    db: Session = Depends(get_db),
    admin: Admin = Depends(Admin.get_owner),
):
    """How pinned links would change when they follow x-ui. Changes nothing."""
    if (link_id is None) == (host_id is None):
        raise HTTPException(status_code=400, detail="Send link_id or host_id")

    if host_id is not None:
        if not host_service.get_host(db, host_id):
            raise HTTPException(status_code=404, detail="Host not found")
        links = switch.pinned_links_of_host(db, host_id)
    else:
        link = switch.pinned_link(db, link_id)
        if not link:
            raise HTTPException(status_code=404, detail="Link not found")
        links = [link]

    return {"links": [switch.preview(link) for link in links]}


@router.post("/inbound-links/switch")
def switch_links(
    body: SwitchRequest,
    db: Session = Depends(get_db),
    admin: Admin = Depends(Admin.get_owner),
):
    shown = {link.id: link.new for link in body.links}
    if not switch.switch(db, shown):
        raise HTTPException(status_code=409, detail=switch.CHANGED)

    return {"switched": len(shown)}


@router.put("/inbound-links/{link_id}", response_model=InboundLinkResponse)
def modify_link(
    link_id: int,
    values: Dict[str, Any] = Body(...),
    confirm_shared: bool = False,
    db: Session = Depends(get_db),
    admin: Admin = Depends(Admin.get_owner),
):
    db_link = service.get_link(db, link_id)
    if not db_link:
        raise HTTPException(status_code=404, detail="Link not found")

    if values.get("pinned", db_link.pinned) != db_link.pinned:
        # an old form would write its values over the switched link
        raise HTTPException(status_code=409, detail=LINK_CHANGED)

    # the two kinds of links have other rules, and only a switch changes the kind
    pinned = db_link.pinned
    try:
        link = (PinnedLink if pinned else InboundLinkCreate).parse_obj(values)
    except ValidationError as error:
        raise RequestValidationError(
            [{**one, "loc": ("body", *one["loc"])} for one in error.errors()]
        )

    db_inbound = service.get_inbound_for_link(db, link.inbound_id)
    if not db_inbound:
        raise HTTPException(status_code=404, detail="Inbound not found")
    db_link = service.get_link(db, link_id, lock=True)
    if not db_link:  # deleted meanwhile
        raise HTTPException(status_code=404, detail="Link not found")
    if db_link.pinned != pinned:
        raise HTTPException(status_code=409, detail=LINK_CHANGED)
    moved = db_inbound.id != db_link.inbound_id
    if moved and db_inbound.protocol in NO_LINK_TYPES:
        raise HTTPException(status_code=400, detail=NO_LINKS)
    if service.needs_address(db_inbound, link):
        raise HTTPException(status_code=400, detail=NEEDS_ADDRESS)

    confirmed = _confirmed(db_inbound, link, confirm_shared, db_link)
    return service.update_link(db, db_link, link, confirmed)


@router.post("/inbound-links/{link_id}/copy", response_model=InboundLinkResponse)
def copy_link(
    link_id: int,
    db: Session = Depends(get_db),
    admin: Admin = Depends(Admin.get_owner),
):
    db_link = service.get_link(db, link_id)
    if not db_link:
        raise HTTPException(status_code=404, detail="Link not found")
    db_inbound = service.get_inbound_for_link(db, db_link.inbound_id)
    if not db_inbound:  # deleted meanwhile
        raise HTTPException(status_code=404, detail="Inbound not found")
    if db_inbound.protocol in NO_LINK_TYPES:
        raise HTTPException(status_code=400, detail=NO_LINKS)

    try:
        return service.copy_link(db, db_link)
    except ValueError:
        raise HTTPException(
            status_code=400, detail="This link has a wrong setting. Edit it first."
        )


@router.delete("/inbound-links/{link_id}")
def delete_link(
    link_id: int,
    db: Session = Depends(get_db),
    admin: Admin = Depends(Admin.get_owner),
):
    db_link = service.get_link(db, link_id)
    if not db_link:
        raise HTTPException(status_code=404, detail="Link not found")

    service.remove_link(db, db_link)
    return {}
