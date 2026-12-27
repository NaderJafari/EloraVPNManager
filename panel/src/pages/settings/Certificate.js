import { TextField } from 'ui/fields';
import { t } from 'ui/i18n';
import { Note } from 'ui/kit';
import SettingsForm from './SettingsForm';

const NAMES = ['UVICORN_SSL_CERTFILE', 'UVICORN_SSL_KEYFILE'];

const Certificate = ({ settings, inDocker }) =>
  inDocker ? (
    <Note>{t('Docker manages the https certificate.')}</Note>
  ) : (
    <SettingsForm settings={settings} names={NAMES}>
      <TextField
        name="UVICORN_SSL_CERTFILE"
        label={t('File of the public certificate')}
        dir="ltr"
        hint={t('The full path on the server. https starts when both files are set.')}
      />
      <TextField name="UVICORN_SSL_KEYFILE" label={t('File of the private key')} dir="ltr" />
    </SettingsForm>
  );

export default Certificate;
