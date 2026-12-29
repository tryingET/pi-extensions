/**
summary: "Loads workstation inference contracts, registers provider models, streams completions, and exposes status and refresh commands."
read_when:
  - "Changing workstation contract validation, health checks, provider registration, model streaming, or the refresh command."
*/
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import {
  admissibleModels,
  CANARY_CONTRACT_ENV,
  CONTRACT_ENV,
  CONTRACT_JSON_ENV,
  CONTRACT_WRITER_SCRIPT,
  type ContractStatus,
  contractApiKey,
  contractCapacityStatus,
  DEFAULT_PROVIDER_ID,
  DEFAULT_PROVIDER_NAME,
  DEFAULT_WORKSTATION_ROOT,
  defaultContractPath,
  defaultHealthUrl,
  INKLING_CONTRACT_ENV,
  normalizeBaseUrl,
  notifyOrLog,
  primeWorkstationHealth,
  providerModel,
  readRegistrationSnapshot,
  resolveContractStatus,
  WORKSTATION_API_ID,
  WORKSTATION_ROOT_ENV,
  type WorkstationInferenceContract,
  workstationProviderHotPathStatus,
  workstationRoot,
} from "./workstation-inference-contract.ts";
import { streamWorkstationInference } from "./workstation-inference-stream.ts";
import {
  describeRepairs,
  registerToolArgumentHygiene,
} from "./workstation-tool-argument-hygiene.ts";

/** Set to "1" to surface every repaired tool argument in the TUI. */
const TOOL_ARGUMENT_HYGIENE_NOTIFY_ENV = "WORKSTATION_TOOL_ARGUMENT_HYGIENE_NOTIFY";

export {
  clearWorkstationContractCache,
  clearWorkstationHealthCache,
  clearWorkstationProviderCaches,
  primeWorkstationHealth,
  providerModel,
  refreshWorkstationContractGeneration,
  resolveContractStatus,
  workstationProviderHotPathStatus,
} from "./workstation-inference-contract.ts";
export { streamWorkstationInference } from "./workstation-inference-stream.ts";
export {
  registerToolArgumentHygiene,
  repairToolArguments,
} from "./workstation-tool-argument-hygiene.ts";

/** Run the workstation job once; undefined means it wrote the contract. */
async function writeContract(pi: ExtensionAPI): Promise<string | undefined> {
  const result = await pi.exec("python3", [CONTRACT_WRITER_SCRIPT], {
    cwd: workstationRoot(),
    timeout: 60_000,
  });
  if (result.code === 0) return undefined;
  return [`contract writer exited ${result.code}`, result.stdout.trim(), result.stderr.trim()]
    .filter(Boolean)
    .join("\n");
}

function statusText(status: ContractStatus): string {
  const contract = status.contract;
  const generation = status.generation;
  const unhealthy = status.health?.filter((entry) => entry.unhealthy).length ?? 0;
  const lines = [
    `status: ${status.status}`,
    `declaration: ${status.declaration ?? "unknown"}`,
    `capacity_admission: ${JSON.stringify(status.capacity ?? [])}`,
    `registered_models: ${(status.registeredModels ?? []).join(", ") || "none"}`,
    status.withdrawal ? `withdrawal: ${status.withdrawal}` : undefined,
    `summary: ${status.summary}`,
    status.source ? `source: ${status.source}` : undefined,
    status.detail ? `detail: ${status.detail}` : undefined,
    generation?.initialized
      ? `contract_generation: ${generation.generationId} (${generation.modelCount} models from ${generation.sourceCount} sources)`
      : "contract_generation: uninitialized",
    generation?.refreshInFlight ? "contract_refresh: in-flight" : undefined,
    generation?.lastRefreshError
      ? `contract_refresh_error: ${generation.lastRefreshError}`
      : undefined,
    status.health
      ? `health_cache: ${status.health.length} endpoints, ${unhealthy} unhealthy`
      : undefined,
    contract ? `provider: ${contract.provider_id ?? DEFAULT_PROVIDER_ID}` : undefined,
    contract ? `base_url: ${normalizeBaseUrl(contract.base_url)}` : undefined,
    contract ? `health_url: ${contract.health_url ?? defaultHealthUrl(contract)}` : undefined,
    contract ? `authority: ${contract.authority ?? "unspecified"}` : undefined,
    contract ? `family/surface: ${contract.family ?? "?"}/${contract.surface ?? "?"}` : undefined,
    contract
      ? `models: ${contract.models.map((model) => model.pi_model_id ?? model.id).join(", ")}`
      : undefined,
    contract?.recovery_hint ? `recovery_hint: ${contract.recovery_hint}` : undefined,
  ];
  return lines.filter((line): line is string => Boolean(line)).join("\n");
}

function registerContractProvider(
  pi: ExtensionAPI,
  contract: WorkstationInferenceContract,
): string {
  const providerId = contract.provider_id ?? DEFAULT_PROVIDER_ID;
  pi.registerProvider(providerId, {
    name: contract.provider_name ?? DEFAULT_PROVIDER_NAME,
    baseUrl: normalizeBaseUrl(contract.base_url),
    apiKey: contractApiKey(contract),
    api: WORKSTATION_API_ID,
    models: contract.models.map(providerModel),
    streamSimple: (model, context, options) =>
      streamWorkstationInference(model, context, options, pi),
  });
  return providerId;
}

export default async function (pi: ExtensionAPI) {
  const initial = await resolveContractStatus({ checkHealth: false, refreshContracts: true });
  let registeredProviderId: string | undefined;
  let registeredIds: string[] = [];
  let lastPrimedSignature: string | undefined;
  const reconcileRegistration = async (
    status: ContractStatus,
    options: { skipRedundantHealthPrime?: boolean } = {},
  ) => {
    if (registeredProviderId) {
      if (typeof pi.unregisterProvider === "function") {
        pi.unregisterProvider(registeredProviderId);
        registeredProviderId = undefined;
        registeredIds = [];
        status.withdrawal =
          "provider registration removed; retained selected/UI objects are fenced at dispatch";
      } else {
        status.withdrawal =
          "host cannot remove registration; retained selected/UI entries are fenced at dispatch";
      }
    }
    // Health and other awaited work may have withdrawn the earlier declaration.
    // Independent reader, not the cache's potentially earlier in-flight refresh.
    try {
      const current = await readRegistrationSnapshot();
      status.contract = current.contract;
      status.source = current.source;
      status.generation = current.generation;
      status.declaration = "valid";
      status.capacity = contractCapacityStatus(current.contract);
      status.status = status.status === "unhealthy" ? "unhealthy" : "ok";
      status.summary = "workstation declaration re-read for registration";
    } catch (error) {
      status.contract = undefined;
      status.capacity = [];
      status.declaration = "invalid";
      status.status = "invalid";
      status.summary = "current workstation registration source is unavailable";
      status.detail = error instanceof Error ? error.message : String(error);
    }
    const models = status.contract ? admissibleModels(status.contract) : [];
    status.registeredModels = [...registeredIds];
    if (status.declaration === "valid" && status.contract && models.length) {
      registeredProviderId = registerContractProvider(pi, { ...status.contract, models });
      registeredIds = models.map((m) => m.pi_model_id ?? m.id ?? "");
      status.registeredModels = [...registeredIds];
      const currentSignature = JSON.stringify([
        status.contract.health_url ?? defaultHealthUrl(status.contract),
        registeredIds,
      ]);
      const alreadyPrimedSame =
        Boolean(options.skipRedundantHealthPrime) && currentSignature === lastPrimedSignature;
      if (!alreadyPrimedSame) {
        lastPrimedSignature = currentSignature;
        void primeWorkstationHealth().catch(() => {});
      }
    }
  };

  if (typeof pi.on === "function") {
    // Pi1.1 keeps old ModelRuntime registrations across /reload. Factory-time
    // unregister only filters the new queue; revoke our inherited id after bind.
    pi.on("session_start", async () => {
      if (registeredProviderId !== DEFAULT_PROVIDER_ID) pi.unregisterProvider(DEFAULT_PROVIDER_ID);
      await reconcileRegistration(
        await resolveContractStatus({ checkHealth: false, refreshContracts: true }),
        { skipRedundantHealthPrime: true },
      );
    });

    // Repair wrapping newlines the qwen3_coder XML tool parser leaks into arguments.
    // Read-modify of already-validated tool input; grants no runtime authority.
    registerToolArgumentHygiene(pi, {
      onRepair:
        process.env[TOOL_ARGUMENT_HYGIENE_NOTIFY_ENV] === "1"
          ? (repairs) => console.error(describeRepairs(repairs))
          : undefined,
    });
  }

  pi.registerCommand("workstation-inference", {
    description: "Show read-only workstation inference provider status",
    handler: async (args, ctx) => {
      const trimmed = args.trim();
      const firstSpace = trimmed.search(/\s/);
      const action =
        (firstSpace < 0 ? trimmed : trimmed.slice(0, firstSpace)).toLowerCase() || "status";
      if (action === "help") {
        notifyOrLog(
          ctx,
          [
            "/workstation-inference status  Reload contracts and show blocking health status",
            "/workstation-inference hot-path  Show in-memory generation and health-cache status",
            "/workstation-inference refresh  Copy the model list from soma now (a timer does it every 2 minutes)",
            "/workstation-inference contract  Show the expected contract path/env",
          ].join("\n"),
        );
        return;
      }
      if (action === "hot-path") {
        notifyOrLog(ctx, JSON.stringify(workstationProviderHotPathStatus(), null, 2));
        return;
      }
      if (action === "contract") {
        notifyOrLog(
          ctx,
          [
            `contract env: ${CONTRACT_ENV}`,
            `canary contract env: ${CANARY_CONTRACT_ENV}`,
            `Inkling contract env: ${INKLING_CONTRACT_ENV}`,
            `inline contract env: ${CONTRACT_JSON_ENV}`,
            `workstation root env: ${WORKSTATION_ROOT_ENV}`,
            `default workstation root: ${DEFAULT_WORKSTATION_ROOT}`,
            `default path: ${defaultContractPath()}`,
          ].join("\n"),
        );
        return;
      }
      if (action === "refresh") {
        const failure = await writeContract(pi);
        const status = await resolveContractStatus({
          checkHealth: !failure,
          refreshContracts: true,
        });
        await reconcileRegistration(status);
        notifyOrLog(
          ctx,
          failure
            ? `workstation inference refresh failed\n${failure}`
            : `refresh: ok\n${statusText(status)}`,
          failure ? "error" : "info",
        );
        return;
      }
      if (action !== "status") {
        notifyOrLog(ctx, `unknown action: ${action}; try /workstation-inference help`, "warning");
        return;
      }
      const status = await resolveContractStatus({
        checkHealth: true,
        refreshContracts: true,
      });
      await reconcileRegistration(status);
      notifyOrLog(ctx, statusText(status));
    },
  });

  await reconcileRegistration(initial);
}
