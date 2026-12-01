// Starter deck so a new save is playable right away.
const pairs = [
  ['CIA Triad', 'Confidentiality, integrity and availability: the three core goals of information security'],
  ['Phishing', 'A social engineering attack that uses deceptive messages to trick people into revealing credentials or running malware'],
  ['Ransomware', 'Malware that encrypts a victim’s files and demands payment for the decryption key'],
  ['Multi-factor authentication', 'Requiring two or more different kinds of proof of identity, such as something you know plus something you have'],
  ['Least privilege', 'Giving users and processes only the minimum access they need to do their job'],
  ['Zero-day', 'A vulnerability that is exploited before the vendor knows about it or has released a patch'],
  ['Hashing', 'A one-way function that turns data into a fixed-length digest, used to verify integrity'],
  ['Symmetric encryption', 'Encryption in which the same key is used to encrypt and decrypt'],
  ['Asymmetric encryption', 'Encryption that uses a public key to encrypt and a matching private key to decrypt'],
  ['Firewall', 'A device or program that filters network traffic according to a set of rules'],
  ['IDS', 'Intrusion detection system: monitors traffic or hosts and alerts on suspicious activity without blocking it'],
  ['DDoS', 'Flooding a service from many machines at once to make it unavailable'],
  ['VPN', 'An encrypted tunnel that carries traffic across an untrusted network'],
  ['Social engineering', 'Manipulating people, rather than systems, into breaking security procedures'],
  ['Patch management', 'The process of finding, testing and installing software updates that fix vulnerabilities'],
  ['SIEM', 'A platform that collects and correlates logs from many sources to detect and investigate security events'],
];

export const SAMPLE_DECK = {
  id: 'sample',
  name: 'Cybersecurity Starter',
  source: 'Built-in sample',
  createdAt: 0,
  items: pairs.map(([term, def], i) => ({ id: `sample_${i}`, kind: 'pair', term, def })),
};
