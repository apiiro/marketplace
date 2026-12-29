---
name: guardian-pqc
description: "Use for an Apiiro post-quantum (PQC) readiness report or crypto inventory question across apps/repos (quantum-vulnerable or weak algorithms, key sizes, TLS versions). One repo's risks: guardian-risks; fixing: guardian-fix."
---

**In the Apiiro plugin for Claude Code, CLI updates and hook setup stay with the user.**

- Run every `apiiro` command with automatic updates off: set `APIIRO_AUTO_UPDATE=off` for that command only, and leave the shell's own environment as it was (in bash or zsh: `APIIRO_AUTO_UPDATE=off apiiro ...`). The command then runs the installed CLI: it downloads no new version and changes no installed hooks
- Update the CLI only when the user asks for it: they run `apiiro update`, or you run it after they agree. Tell them first that an update also refreshes the hook files they installed. `apiiro update` is the one command to run without `APIIRO_AUTO_UPDATE=off`, because it does nothing while updates are off
- Do not run `apiiro init`, `apiiro agents install`, or an `apiiro hooks` install command. They change coding-agent or git settings outside this plugin. If the user wants the Apiiro prevention hooks or a git commit hook, point them to https://github.com/apiiro/marketplace#installation and let them run the command themselves

# Apiiro Post-Quantum Readiness

Produce a post-quantum cryptography readiness report from the cryptography Apiiro found in first-party code.

## Scope

- Called with no other input: cover every application and repository in the organization and produce the full report below. Do not ask clarifying questions.
- Called with a repository, application, team or specific question (for example "code that accepts TLS below 1.2"): narrow to that scope and answer the question with the queries below. Produce the full report only if the user asks for readiness or posture.

## Data: crypto entities

Crypto entities are exactly three subtypes of the `FrameworkUsage` (Technology) type. Every query uses `--type FrameworkUsage` and selects the subtype with a type switch:

```
(subject match <Type> ts => (!!ts && <condition on ts>), else false)
```

```bash
apiiro explorer '<ApiiroQL>' --type FrameworkUsage --page-size 1000 --max-pages -1 --limit 100000 -o json
```

- Never use a subtype (`EncryptionAlgorithmFrameworkUsage`, `DigitalSignatureFrameworkUsage`, `TlsFrameworkUsage`) as `--type`, and never write `subject.<crypto field>` outside the type switch.
- Never match on title, technology name, library name or repository name, and never fall back to a text search.
- Do not add filters the user did not ask for, such as excluding repositories by name.
- Run all three subtypes (encryption, signatures, TLS), not only encryption.
- Run the queries on every request, even when earlier messages said a type or data was unavailable.
- Run queries one at a time. For a large organization raise `--wait` (default 300 seconds).
- If a query returns exactly 100000 rows, say that its counts are capped.
- Conclude that data is missing only when `apiiro explorer` returns an error or zero rows, and then show the query you ran.

The result rows do not contain the crypto fields below. They carry only the common columns: `name`, `frameworkType`, `codeReferences` (file and line), `repository` (key, name, `businessImpact`) and `applications`. The crypto fields can be used only in the query condition, so build every breakdown by running one query per bucket (each `quantumResistance` value, each `algorithmType`, each algorithm, each TLS condition) and counting the rows.

String comparisons are case-sensitive. `algorithm` keeps the library's spelling, so prefer conditions on `algorithmType`, `quantumResistance`, `nistEquivalent` and `classicalStrength`. When you match `algorithm`, use the spellings below, and OR the alternatives where a family has several.

### EncryptionAlgorithmFrameworkUsage

- `algorithm`: for example `RSA`, `EC`, `DH`, `ML-KEM`, `Hybrid-ML-KEM`, `AES`, `ChaCha20`, `ChaCha20-Poly1305`, `Salsa20`, `DES`, `DESede` / `TripleDES` / `3DES`, `Blowfish`, `RC4`, `RC2`, `RC5`, `CAST`, `SHA-256`, `SHA-384`, `SHA-512`, `SHAKE256`, `BLAKE3`
- `algorithmType` (`Symmetric`, `Asymmetric`, `Hash`), `keyLength`, `encryptionMode`, `cryptoPadding`, `classicalStrength` (bits), `nistEquivalent` (`< L1`, `L1`, `L3`, `L5`)
- `quantumResistance`: `Safe`, `Quantum acceptable`, `Not resistant`, `Unknown`

```
(subject match EncryptionAlgorithmFrameworkUsage ts => (!!ts && ts.quantumResistance == "Not resistant"), else false)
```

### DigitalSignatureFrameworkUsage

- `algorithm`: for example `RSA`, `Elliptic Curve`, `Edwards-curve`, `DSA`, `GOST`, `Module-Lattice`, `SPHINCSPlus`, `Falcon`, `LMS`, `XMSS`, `XMSSMT`, `Picnic`
- `keyLength`, `hashFunction` (for example `MD5`, `SHA1`, `SHA256`), `nistLevel`, `classicalStrength`
- `quantumResistance`: same values as above

```
(subject match DigitalSignatureFrameworkUsage ts => (!!ts && ts.quantumResistance == "Not resistant"), else false)
```

### TlsFrameworkUsage

- `supportedVersions`: set of `SslV2`, `SslV3`, `TlsV1_0`, `TlsV1_1`, `TlsV1_2`, `TlsV1_3`
- `lowestSupportedVersion`: one of the above, or null
- `versionExplicit`: false means the code relies on the library default version

TLS below 1.2:

```
(subject match TlsFrameworkUsage ts => (!!ts && (ts.supportedVersions.contains("TlsV1_1") || ts.supportedVersions.contains("TlsV1_0") || ts.supportedVersions.contains("SslV2") || ts.supportedVersions.contains("SslV3"))), else false)
```

For "all crypto", use one multi-arm switch:

```
(subject match EncryptionAlgorithmFrameworkUsage e => (!!e && <condition>), DigitalSignatureFrameworkUsage d => (!!d && <condition>), TlsFrameworkUsage t => (!!t && <condition>), else false)
```

Put conditions on fields every technology has outside the type switch, on `subject`.

### Function of each usage

- Key establishment: `EncryptionAlgorithmFrameworkUsage` with `algorithmType` Asymmetric (`RSA`, `EC`, `DH`, `ML-KEM`). Some languages record ECDSA signing as `EC` here, so call `EC` usages "key establishment or signing".
- Encryption: `EncryptionAlgorithmFrameworkUsage` with `algorithmType` Symmetric
- Hashing: `EncryptionAlgorithmFrameworkUsage` with `algorithmType` Hash. This covers SHA-2, SHAKE and BLAKE3 only; MD5 and SHA-1 appear only as a signature `hashFunction`, so do not report that no weak hashing exists.
- Signature: `DigitalSignatureFrameworkUsage`
- Transport: `TlsFrameworkUsage`

## Report (default, no other input)

1. Posture: algorithms in use by function (key establishment, encryption, signature, hashing, transport), with key sizes, by application and repository. Show counts of Safe, Quantum acceptable, Not resistant and Unknown. Get key sizes from per-bucket queries on `keyLength` (for example `ts.keyLength < 2048`, `ts.keyLength == 2048` and `ts.keyLength >= 3072` for `RSA`), counted like the other breakdowns.
2. Risks:
   - Quantum-vulnerable: `quantumResistance` is `Not resistant`.
   - Classically weak:
     - Encryption: `classicalStrength` below 112, `nistEquivalent` `< L1`, `DES`, `DESede` / `TripleDES` / `3DES`, `Blowfish`, `RC4`, `RC2`, `RC5` or `CAST`, `encryptionMode` `ECB`, or `RSA` with `cryptoPadding` `NoPadding`.
     - Signatures: `DSA`, or `hashFunction` `MD5` or `SHA1`.
     - TLS: supports anything below `TlsV1_2`.

   Rank by internet exposure, business impact and sensitive data, then by usage count. Get them from `apiiro repositories --max-pages -1 -o json` (`isInternetExposed`, `businessImpact`, `hasPiiData`, `hasPhiData`, `hasPaymentsData`, `isDeployed`), joined to the rows by repository key, and `apiiro applications --max-pages -1 -o json`.

   When the organization enables the built-in Weak Digital Signature, Weak Encryption Algorithm, Deprecated TLS and Quantum-Vulnerable policies, they raise risks; mention guardian-risks for those.
3. Recommendations: for each finding, the target algorithm and the federal date it relates to:
   - Key establishment (RSA, ECDH, DH): ML-KEM (FIPS 203), ML-KEM-1024 for CNSA 2.0, or hybrid ML-KEM in TLS. Federal key-establishment deadline 2030.
   - Signatures (RSA, ECDSA, EdDSA, DSA): ML-DSA (FIPS 204) or SLH-DSA (FIPS 205). Federal signature deadline 2031.
   - Symmetric: AES-256. Replace DES, 3DES, Blowfish, RC4, RC2, RC5 and CAST now.
   - TLS: TLS 1.2 minimum, prefer TLS 1.3 with hybrid ML-KEM key exchange where available. Remove SSL, TLS 1.0 and TLS 1.1 now.
   - NIST IR 8547: 112-bit classical algorithms are deprecated after 2030 and disallowed after 2035.

   For the top applications give the algorithm and key size, one example file and line, and the owners. Take the owners from `pointsOfContact` and `businessUnit` in `apiiro applications --max-pages -1 -o json`, joined by application key; when both are empty, write "no owner set" and do not guess one.

Write one self-contained HTML file with: KPI cards (total crypto usages, Not resistant, classically weak, applications affected), the posture table, the ranked risk table, the recommendation per finding, and the Explorer queries used. Write it to the path the user names, otherwise to `pqc-readiness.html` in the home directory, never inside a repository working tree: it holds organization-wide file paths and owners. Then tell the user the file path and summarize the result in two sentences.
