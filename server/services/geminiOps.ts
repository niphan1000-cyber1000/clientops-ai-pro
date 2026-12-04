import { GoogleGenAI, Type } from '@google/genai';
import type { AiAnalysisResult } from '../../src/types/clientops.ts';
import { clientOpsStore } from '../core/store.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function analyzeOperationalContext(input: {
  tenantId: string;
  query: string;
  incidentId?: string;
}): Promise<AiAnalysisResult> {
  const ai = getGeminiClient();
  const estate = clientOpsStore.getEstateSummaryForTenant(input.tenantId);
  const tenantIncidents = clientOpsStore.getIncidentsForTenant(input.tenantId);
  const tenantAdapters = clientOpsStore.getAdaptersForTenant(input.tenantId);
  const tenantDevices = clientOpsStore.getDevicesForTenant(input.tenantId);
  const tenantPlaybooks = clientOpsStore.getPlaybooksForTenant(input.tenantId);

  const incident = input.incidentId
    ? tenantIncidents.find((i) => i.id === input.incidentId)
    : undefined;

  // Strictly scoped to the authenticated user's tenant (P1-05 fix)
  const operationalSnapshot = {
    tenantId: input.tenantId,
    tenantName: estate.tenantName,
    dataMode: estate.dataMode,
    estateTotals: {
      totalDevices: estate.totalDevices,
      seededSampleDevices: estate.seededSampleDevices,
      osBreakdown: estate.osBreakdown,
      patchCompliancePct: estate.patchCompliancePct,
      securityPolicyCompliancePct: estate.securityPolicyCompliancePct,
      mttdMinutes: estate.mttdMinutes,
      mttrMinutes: estate.mttrMinutes,
    },
    adapters: tenantAdapters.map((a) => ({
      id: a.id,
      name: a.name,
      osSupport: a.osSupport,
      healthPercent: a.healthPercent,
      healthyCount: a.healthyCount,
      totalCount: a.totalCount,
      status: a.status,
    })),
    openIncidents: tenantIncidents,
    focusedIncident: incident ?? null,
    degradedDevices: tenantDevices.filter(
      (d) => d.complianceState !== 'Compliant' || d.predictiveRiskScore >= 50
    ),
    availablePlaybooks: tenantPlaybooks.map((p) => ({
      id: p.id,
      name: p.name,
      requiresHumanApproval: p.requiresHumanApproval,
      targetOs: p.targetOs,
      rollbackStrategy: p.rollbackStrategy,
    })),
  };

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [
      `Operator Question / Investigation Focus: ${input.query}`,
      `Tenant-Scoped ClientOps Telemetry Snapshot (${input.tenantId}):\n${JSON.stringify(operationalSnapshot, null, 2)}`,
    ].join('\n\n'),
    config: {
      systemInstruction: [
        'You are the ClientOps AI Pro Operations Assistant for enterprise Client System Engineers and Security Engineers.',
        'Strict Rules:',
        '1. Every statement must be grounded in the provided tenant-scoped telemetry snapshot (cite specific adapter names, device hostnames, incident IDs, or playbook IDs).',
        '2. Never fabricate metrics or hostnames not present in the snapshot, and explicitly recognize this is DEMO/SIMULATED prototype telemetry.',
        '3. You are strictly advisory and read-only: NEVER claim you executed a privileged action; always note when human approval is required.',
        '4. Highlight cross-OS correlations (Windows, Linux, macOS, Mobile, Cloud) and repeated incident patterns.',
        '5. Keep the response concise, crisp, and actionable for SRE/CSME incident triage.',
      ].join('\n'),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: {
            type: Type.STRING,
            description: 'Concise operational summary answering the query or summarizing the incident.',
          },
          rootCauseHypotheses: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                hypothesis: { type: Type.STRING },
                confidence: { type: Type.STRING },
                supportingEvidence: { type: Type.STRING },
              },
              required: ['hypothesis', 'confidence', 'supportingEvidence'],
            },
          },
          repeatedPatternNote: {
            type: Type.STRING,
            description: 'Notes on repeated incident patterns or fleet-wide drift across OS/adapters.',
          },
          recommendedActions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                action: { type: Type.STRING },
                requiresHumanApproval: { type: Type.BOOLEAN },
                targetPlaybookId: { type: Type.STRING },
              },
              required: ['action', 'requiresHumanApproval'],
            },
          },
          citations: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exact IDs/hostnames/adapters cited from telemetry.',
          },
        },
        required: [
          'summary',
          'rootCauseHypotheses',
          'repeatedPatternNote',
          'recommendedActions',
          'citations',
        ],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as Partial<AiAnalysisResult>;
  return {
    dataMode: 'DEMO',
    tenantId: input.tenantId,
    summary: parsed.summary ?? 'Analysis completed.',
    rootCauseHypotheses: Array.isArray(parsed.rootCauseHypotheses) ? parsed.rootCauseHypotheses : [],
    repeatedPatternNote: parsed.repeatedPatternNote ?? 'No repeated 30-day pattern detected.',
    recommendedActions: Array.isArray(parsed.recommendedActions) ? parsed.recommendedActions : [],
    citations: Array.isArray(parsed.citations) ? parsed.citations : [],
  };
}
