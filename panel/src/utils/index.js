import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import html2canvas from 'html2canvas';

dayjs.extend(utc);
dayjs.extend(timezone);

// The server stores naive UTC and sends no zone, so read it as UTC.
export const parseServerTime = (value) => {
  if (!value) return null;
  return dayjs(/(Z|[+-]\d\d:?\d\d)$/.test(value) ? value : `${value}Z`);
};

// Same answer for the table and the phone card.
export const timeLeft = ({ expired_at, started_at, modified_at }, now = dayjs()) => {
  if (!expired_at) return { label: 'No expiry', value: 0 };
  const end = parseServerTime(expired_at);
  if (!end.isAfter(now)) return { label: 'Expired', value: 100 };
  const days = Math.ceil(end.diff(now, 'day', true));
  const start = parseServerTime(started_at || modified_at);
  const total = start ? end.diff(start) : 0;
  const used = total > 0 ? (100 * dayjs(now).diff(start)) / total : 0;
  return {
    label: `${days} day${days === 1 ? '' : 's'}`,
    value: Math.min(100, Math.max(0, used))
  };
};

const dataForm = (data) => {
  var formData = new FormData();

  for (var i = 0; i < Object.keys(data).length; i++) {
    if (data[Object.keys(data)[i]] !== '' && data[Object.keys(data)[i]] !== null) {
      formData.append(Object.keys(data)[i], data[Object.keys(data)[i]]);
    }
  }

  return formData;
};

const getExpireTime = (value) => {
  let numberOfMlSeconds = new Date().getTime();
  let addMlSeconds = 24 * value * 60 * 60 * 1000;
  let newDateObj = new Date(numberOfMlSeconds + addMlSeconds);

  // setexpiredAt(newDateObj.toString());
  return newDateObj.toISOString();
};

const convertToByte = (value) => {
  return value * Math.pow(1024, 3).toFixed(0);
};

const convertByteToInt = (value) => {
  return value / Math.pow(1024, 3);
};

const uuidGenerator = () => {
  return ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) =>
    (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)
  );
};

const emailGenerator = () => {
  return Math.random().toString(36).slice(2, 8);
};

export const exportAsImage = async (element, imageFileName) => {
  const html = document.getElementsByTagName('html')[0];
  const body = document.getElementsByTagName('body')[0];
  let htmlWidth = html.clientWidth;
  let bodyWidth = body.clientWidth;

  const newWidth = element.scrollWidth - element.clientWidth;

  if (newWidth > element.clientWidth) {
    htmlWidth += newWidth;
    bodyWidth += newWidth;
  }

  html.style.width = htmlWidth + 'px';
  body.style.width = bodyWidth + 'px';
  const canvas = await html2canvas(element, {
    scale: 2,
    allowTaint: false,
    imageTimeout: 5000,
    useCORS: true
  });
  const image = canvas.toDataURL('image/jpeg', 2.0);
  getDevice() ? shareImage(image, imageFileName) : downloadImage(image, imageFileName);
  html.style.width = null;
  body.style.width = null;
};

export const getDevice = () => {
  const ua = navigator.userAgent;
  if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) {
    return 'tablet';
  }
  if (
    /Mobile|iP(hone|od)|Android|BlackBerry|IEMobile|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/.test(
      ua
    )
  ) {
    return true;
  }
  return false;
};

const shareImage = async (blobs, imageFileName) => {
  const blob = await (await fetch(blobs)).blob();

  const filesArray = [
    new File([blob], `${imageFileName}.jpeg`, {
      type: blob.type,
      lastModified: new Date().getTime()
    })
  ];
  const shareData = {
    files: filesArray
  };

  navigator
    .share(shareData)
    .then(() => {
      console.log('Shared successfully');
    })
    .catch((err) => console.log(err));
};

const downloadImage = (blob, fileName) => {
  const fakeLink = window.document.createElement('a');
  fakeLink.style = 'display:none;';
  fakeLink.download = fileName;

  fakeLink.href = blob;

  document.body.appendChild(fakeLink);
  fakeLink.click();
  document.body.removeChild(fakeLink);

  fakeLink.remove();
};

export { uuidGenerator, dataForm, getExpireTime, convertToByte, convertByteToInt, emailGenerator };
