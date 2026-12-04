const sharp = require('sharp');

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const clean = (value) => typeof value === 'string' ? value.trim() : '';

function photoFields(body = {}) {
  const values = {};
  const errors = {};
  for (const [name, max] of [['caption', 150], ['alt', 500], ['notes', 1000], ['confirmedBy', 150], ['guardianName', 120]]) {
    values[name] = clean(body[name]);
    if (values[name].length > max) errors[name] = `Use ${max} characters or fewer.`;
  }
  values.confirmedOn = clean(body.confirmedOn);
  values.children = body.children === 'yes';
  values.guardianConsent = body.guardianConsent === 'yes';
  if (!values.caption) errors.caption = 'Write a short description of the photo.';
  if (!values.alt) errors.alt = 'Describe the image for someone who cannot see it.';
  if (!values.confirmedBy) errors.confirmedBy = 'Write who said yes to using this photo.';
  const date = new Date(values.confirmedOn);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.confirmedOn) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== values.confirmedOn) {
    errors.confirmedOn = 'Choose a valid date they said yes.';
  } else if (values.confirmedOn > new Date().toISOString().slice(0, 10)) errors.confirmedOn = 'This date is in the future. Check the date.';
  if (!['yes', 'no'].includes(body.children)) errors.children = 'Choose whether children appear in this photo.';
  if (values.children && !['yes', 'no'].includes(body.guardianConsent)) errors.guardianConsent = 'Choose whether a parent or guardian said yes.';
  if (values.children && values.guardianConsent && !values.guardianName) errors.guardianName = 'Write the parent or guardian’s name.';
  return { values, errors };
}

async function preparePhoto(bytes) {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > MAX_FILE_BYTES) throw new Error('Choose a photo up to 10 MB.');
  try {
    const image = sharp(bytes, { limitInputPixels: 40 * 1000 * 1000, failOn: 'warning' });
    const metadata = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(metadata.format) || (metadata.pages || 1) > 1) throw new Error('format');
    const variants = [];
    for (const variant of [640, 1280]) {
      // Re-encoding strips EXIF, including GPS. Rotation follows the original's
      // orientation; neither SVG nor the original upload is ever served.
      const { data, info } = await image.clone().rotate().flatten({ background: '#fff' })
        .resize({ width: variant, height: variant, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 82 }).toBuffer({ resolveWithObject: true });
      if (data.length > 2500000) throw new Error('size');
      variants.push({ variant, width: info.width, height: info.height, jpeg_bytes: data });
    }
    return variants;
  } catch {
    throw new Error('Choose a valid JPG, PNG or WebP photo, up to 40 megapixels.');
  }
}

module.exports = { MAX_FILE_BYTES, photoFields, preparePhoto };
