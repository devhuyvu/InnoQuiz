import kafkaJs from "kafkajs";

export function attemptKafkaConfig(env = process.env) {
  const brokers = env.KAFKA_BROKERS?.split(",").map((broker) => broker.trim()).filter(Boolean);
  const namespace = env.KAFKA_NAMESPACE || "local";
  if (!brokers?.length || !/^[a-z0-9-]{1,40}$/.test(namespace)) throw new Error("Invalid Kafka broker configuration");
  const loopback = brokers.every((broker) => /^(?:127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(broker));
  const ssl = env.KAFKA_TLS === "true";
  if (!ssl && !loopback) throw new Error("Kafka requires TLS outside loopback");

  const mechanism = env.KAFKA_SASL_MECHANISM;
  const username = env.KAFKA_SASL_USERNAME;
  const password = env.KAFKA_SASL_PASSWORD;
  if ((mechanism || username || password) &&
      (!["plain", "scram-sha-256", "scram-sha-512"].includes(mechanism) || !ssl || !username || !password)) {
    throw new Error("Invalid Kafka SASL configuration");
  }

  const kafka = new kafkaJs.Kafka({
    clientId: `quizhub-${namespace}`,
    brokers,
    ssl,
    ...(mechanism ? { sasl: { mechanism, username, password } } : {}),
    connectionTimeout: 3000,
    requestTimeout: 5000,
    retry: { retries: 3, maxRetryTime: 3000 },
    logLevel: kafkaJs.logLevel.NOTHING,
  });
  return { kafka, topic: `quizhub.${namespace}.attempt-events.v1`, groupId: `quizhub.${namespace}.reports-v1` };
}
