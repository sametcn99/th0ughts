import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

export const images = {
  postgres: "postgres:18.7-bookworm",
  mongodb: "mongo:8.0",
  mysql: "mysql:8.4",
  mariadb: "mariadb:11.8",
  S3: "minio/minio:RELEASE.2025-09-07T16-13-09Z",
};
type Driver = keyof typeof images;
const drivers = Object.keys(images) as Driver[];
// Only use the local daemon. No pulls, host mounts or reused databases.
export async function withServices<T>(
  run: (env: NodeJS.ProcessEnv) => T,
  required = false,
) {
  const containers: string[] = [];
  const env = { ...process.env };
  for (const name in env)
    if (name.startsWith("TEST_") && name !== "TEST_BINARY") delete env[name];
  function docker(
    args: string[],
    vars: Record<string, string> = {},
    soft = false,
  ) {
    const r = spawnSync(
      "docker",
      ["--host", "unix:///var/run/docker.sock", ...args],
      {
        env: { PATH: process.env.PATH, HOME: process.env.HOME, ...vars },
        encoding: "utf8",
        timeout: 30000,
      },
    );
    if (r.status === 0) return r.stdout.trim();
    if (soft) return "";
    throw Error("Local Docker command failed: " + args[0]);
  }
  function cleanup() {
    for (const id of containers.splice(0)) {
      if (!docker(["rm", "-fv", id], {}, true)) {
        console.error("Check disposable container " + id);
        process.exitCode = 1;
      }
    }
  }
  const interrupt = () => {
    cleanup();
    process.exit(130);
  };
  process.once("SIGTERM", interrupt);
  process.once("SIGINT", interrupt);
  try {
    docker(["info", "--format", "{{.ServerVersion}}"]);
    for (const driver of drivers) {
      const image = images[driver];
      if (
        !docker(["image", "inspect", "--format", "{{.Id}}", image], {}, true)
      ) {
        if (required) throw Error("Missing release test image " + image);
        console.log("No cached image:", image);
        continue;
      }
      const password = randomBytes(24).toString("hex");
      const port = {
        postgres: 5432,
        mysql: 3306,
        mariadb: 3306,
        mongodb: 27017,
        S3: 9000,
      }[driver];
      const vars: Record<string, string> = {};
      let probe: string[] = [];
      if (driver === "postgres") {
        vars.POSTGRES_PASSWORD = password;
        probe = ["pg_isready", "-h", "127.0.0.1", "-U", "postgres"];
      }
      if (driver === "mysql") {
        Object.assign(vars, {
          MYSQL_ROOT_PASSWORD: password,
          MYSQL_ROOT_HOST: "%",
          MYSQL_DATABASE: "benchmark",
        });
        probe = ["mysqladmin", "ping", "-h", "127.0.0.1", "--silent"];
      }
      if (driver === "mariadb") {
        Object.assign(vars, {
          MARIADB_ROOT_PASSWORD: password,
          MARIADB_DATABASE: "benchmark",
          MARIADB_ROOT_HOST: "%",
        });
        probe = ["healthcheck.sh", "--connect", "--innodb_initialized"];
      }
      if (driver === "mongodb") {
        Object.assign(vars, {
          MONGO_INITDB_ROOT_USERNAME: "fixture",
          MONGO_INITDB_ROOT_PASSWORD: password,
        });
        probe = ["mongosh", "--quiet", "--eval", "db.runCommand({ping:1}).ok"];
      }
      if (driver === "S3")
        Object.assign(vars, {
          MINIO_ROOT_USER: "fixture",
          MINIO_ROOT_PASSWORD: password,
        });
      const id = docker(
        [
          "run",
          "--pull=never",
          "--rm",
          "-d",
          "-p",
          "127.0.0.1::" + port,
          ...Object.keys(vars).flatMap((k) => ["-e", k]),
          image,
          ...(driver === "S3" ? ["server", "/data"] : []),
        ],
        vars,
      );
      containers.push(id);
      const addr = docker(["port", id, port + "/tcp"]);
      if (!/^127\.0\.0\.1:\d+$/.test(addr))
        throw Error("Unexpected local binding");
      const until = Date.now() + 100000;
      for (;;) {
        const ready =
          driver === "S3"
            ? await fetch("http://" + addr + "/minio/health/ready", {
                redirect: "error",
                signal: AbortSignal.timeout(2000),
              }).then(
                (r) => r.ok,
                () => false,
              )
            : docker(
                [
                  "exec",
                  id,
                  "sh",
                  "-c",
                  'if "$@" >/dev/null 2>&1; then echo ready; fi',
                  "check",
                  ...probe,
                ],
                {},
                true,
              ) === "ready";
        if (ready) break;
        if (Date.now() > until)
          throw Error("Test server unavailable: " + driver);
        await delay(800);
      }
      if (driver === "postgres")
        env.TEST_postgres = `postgres://postgres:${password}@${addr}/postgres?sslmode=disable`;
      if (driver === "mysql" || driver === "mariadb")
        env["TEST_" + driver] = `root:${password}@tcp(${addr})/benchmark`;
      if (driver === "mongodb")
        env.TEST_mongodb = `mongodb://fixture:${password}@${addr}/benchmark?authSource=admin`;
      if (driver === "S3")
        Object.assign(env, {
          TEST_S3: addr,
          TEST_S3_ACCESS: "fixture",
          TEST_S3_SECRET: password,
          TEST_S3_CREATE: "1",
        });
      console.log("Ready:", image);
    }
    return await run(env);
  } finally {
    cleanup();
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", interrupt);
  }
}
