import { useRef, useState } from 'react';
import HttpService from 'components/httpService';
import api from 'components/httpService/api';
import Http from 'components/httpService/Http';

/** Saves a new link, or the one with this id.
 *
 * A link that would show a shared account needs a second yes: the server's question is in
 * `asked`, and the dialog of `confirmRef` opens for it. */
const useSaveLink = (id, onSaved) => {
  const [isSaving, setIsSaving] = useState(false);
  const [asked, setAsked] = useState({});
  const confirmRef = useRef();

  const save = (values, confirmed) => {
    setIsSaving(true);
    const config = confirmed ? [{ params: { confirm_shared: true } }] : [];
    const request = id
      ? HttpService().put(`${api.inboundLinks}/${id}`, values, ...config)
      : HttpService().post(api.inboundLinks, values, ...config);
    request
      .then((res) => {
        Http.success(res);
        confirmRef.current?.close();
        onSaved(res.data);
      })
      // after a success it stays busy: a click while the dialog closes would save again
      .catch((err) => {
        setIsSaving(false);
        const { code, message } = err?.response?.data?.detail ?? {};
        if (code === 'shared_account') {
          setAsked({ message, values });
          confirmRef.current?.open();
          return;
        }
        confirmRef.current?.close();
        Http.error(err);
      });
  };

  return { save, isSaving, asked, confirmRef };
};

export default useSaveLink;
