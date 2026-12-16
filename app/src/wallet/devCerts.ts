import { generateKeyPairSync } from "node:crypto";
import forge from "node-forge";

/**
 * Throw-away self-signed "WWDR" + signer certificates for tests and local dev.
 * Passes signed with these are structurally valid .pkpass files but iOS will
 * REJECT them: only a real Apple Pass Type ID certificate works on devices.
 */
export function createDevCertificates(passTypeIdentifier: string, teamIdentifier: string) {
  const makeKey = () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs1", format: "pem" },
    });
    return { privateKey: forge.pki.privateKeyFromPem(privateKey), publicKey: forge.pki.publicKeyFromPem(publicKey) };
  };

  const now = new Date();
  const later = new Date(now.getTime() + 365 * 86_400_000);

  const caKeys = makeKey();
  const ca = forge.pki.createCertificate();
  ca.publicKey = caKeys.publicKey;
  ca.serialNumber = "01";
  ca.validity.notBefore = now;
  ca.validity.notAfter = later;
  const caAttrs = [{ name: "commonName", value: "DEV ONLY - Fake WWDR (not Apple)" }];
  ca.setSubject(caAttrs);
  ca.setIssuer(caAttrs);
  ca.setExtensions([{ name: "basicConstraints", cA: true }]);
  ca.sign(caKeys.privateKey, forge.md.sha256.create());

  const signerKeys = makeKey();
  const signer = forge.pki.createCertificate();
  signer.publicKey = signerKeys.publicKey;
  signer.serialNumber = "02";
  signer.validity.notBefore = now;
  signer.validity.notAfter = later;
  signer.setSubject([
    { name: "commonName", value: `DEV ONLY Pass Type ID: ${passTypeIdentifier}` },
    { name: "organizationalUnitName", value: teamIdentifier },
  ]);
  signer.setIssuer(caAttrs);
  signer.sign(caKeys.privateKey, forge.md.sha256.create());

  return {
    wwdr: forge.pki.certificateToPem(ca),
    signerCert: forge.pki.certificateToPem(signer),
    signerKey: forge.pki.privateKeyToPem(signerKeys.privateKey),
  };
}
