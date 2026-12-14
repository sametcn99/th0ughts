export const drivers = [
  "sqlite",
  "redb",
  "lmdb",
  "json",
  "json-dir",
  "postgres",
  "mysql",
  "mariadb",
  "mongodb",
];

type Evidence = {
  tests: { name: string; status: string }[];
  specs: { name: string; file: string; passed: boolean }[];
};

export function missingChecks({ tests, specs }: Evidence) {
  const required = [
    "TestEncryptedRecoveryDrill",
    "TestHTTPSProxySession",
    "TestS3RoundTrip",
    "TestMCPBearerRevocation",
    "TestTokenGrantBoundaries",
    "TestWebhookRecoveryAndRetry",
    ...drivers.flatMap((d) => [
      "TestDrivers/" + d,
      "TestPublishingMatrix/" + d,
    ]),
  ];
  const missing = required.filter(
    (name) => !tests.some((t) => t.name === name && t.status === "pass"),
  );
  for (const [file, title] of [
    ["updates.spec.js", "failed-start fallback"],
    ["review.spec.ts", "encrypted backup rejects"],
    ["review.spec.ts", "private access requires"],
    ["review.spec.ts", "site settings warn"],
    ["comments.spec.js", "guest email, image moderation"],
  ]) {
    if (
      !specs.some(
        (s) => s.passed && s.file.endsWith(file) && s.name.includes(title),
      )
    )
      missing.push(file + " · " + title);
  }
  return missing;
}

export function requireReleaseChecks(evidence: Evidence) {
  const missing = missingChecks(evidence);
  if (missing.length)
    throw Error("Missing release checks: " + missing.join(", "));
}
