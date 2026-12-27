import * as yup from 'yup';
import { FLOW_CHANGES, FLOWS } from 'pages/hosts/Picker';
import { useAsk } from 'ui/Dialog';
import { CheckField, NumberField, SelectField, TextField } from 'ui/fields';
import { m, t } from 'ui/i18n';
import { Note } from 'ui/kit';
import { FormPanel, saveRecord } from 'ui/Panel';
import { nameOf } from './list';

const schema = yup.object({
  remark: yup.string().trim().required(m('Write a name.')),
  key: yup.number().typeError(m('Enter a whole number.')).required(m('Enter a whole number.'))
});

const InboundForm = ({ inbound, onClose }) => {
  const [ask, question] = useAsk();
  // x-ui has it under this id: the server refuses another one
  const keyFixed = ['ok', 'off'].includes(inbound.x_ui_state);
  // only VLESS has a flow; without a port x-ui was never read and the protocol is a guess
  const canFlow = inbound.protocol === 'vless' || inbound.port == null || Boolean(inbound.flow);

  const save = async (values) => {
    if (inbound.enable && inbound.host.enable && !values.enable) {
      const agreed = await ask({
        title: t('Turn off the accounts of “{name}”?', { name: nameOf(inbound) }),
        texts: [
          t('Customers no longer get its links, and its accounts are turned off on the server.')
        ],
        ok: t('Turn off'),
        bad: true
      });
      if (!agreed) return false;
    }
    return saveRecord('inbounds', values);
  };

  return (
    <>
      <FormPanel
        title={t('Edit inbound')}
        // old rows may hold null; the hidden ones go back as they are
        initial={{
          id: inbound.id,
          host_id: inbound.host_id,
          key: inbound.key,
          type: inbound.type,
          remark: inbound.remark ?? '',
          flow: inbound.flow ?? null,
          enable: Boolean(inbound.enable)
        }}
        schema={schema}
        save={save}
        onClose={onClose}
      >
        {({ values }) => (
          <>
            <TextField name="remark" label={t('Name')} required maxLength={128} />
            {!keyFixed && (
              <NumberField
                plain
                name="key"
                label={t('x-ui id')}
                required
                hint={t('The ID of the inbound in the x-ui panel')}
              />
            )}
            {canFlow && <SelectField name="flow" label="Flow" empty={t('None')} options={FLOWS} />}
            <CheckField name="enable" label={t('Accounts on')} />
            <div role="status">
              {values.flow !== (inbound.flow ?? null) && <Note>{t(FLOW_CHANGES)}</Note>}
            </div>
          </>
        )}
      </FormPanel>
      {question}
    </>
  );
};

export default InboundForm;
