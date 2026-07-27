import { mkdirSync, writeFileSync } from 'node:fs';

const certificate = process.env.IOS_DISTRIBUTION_CERTIFICATE_BASE64;
const provisioningProfile = process.env.IOS_PROVISIONING_PROFILE_BASE64;
const password = process.env.IOS_DISTRIBUTION_CERTIFICATE_PASSWORD;

if (!certificate || !provisioningProfile || !password) {
  throw new Error('Missing one or more iOS signing secrets.');
}

const credentialDirectory = '.eas/credentials';
mkdirSync(credentialDirectory, { recursive: true });

const certificatePath = `${credentialDirectory}/distribution.p12`;
const provisioningProfilePath = `${credentialDirectory}/profile.mobileprovision`;

writeFileSync(certificatePath, Buffer.from(certificate, 'base64'));
writeFileSync(provisioningProfilePath, Buffer.from(provisioningProfile, 'base64'));
writeFileSync('credentials.json', JSON.stringify({
  ios: {
    provisioningProfilePath,
    distributionCertificate: {
      path: certificatePath,
      password,
    },
  },
}, null, 2));

console.log('Restored temporary iOS signing credentials for this runner.');
