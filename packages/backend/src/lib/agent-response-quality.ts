/** Detect provider payloads that are receipts/metadata only — not substantive content. */

export type PayloadAssessment = {
  thin: boolean;
  reason?: string;
  productName?: string;
  repositoryUrl?: string;
};

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

export function unwrapProviderPayload(body: unknown): unknown {
  const obj = asRecord(body);
  if (!obj) return body;

  if (obj.data !== undefined) return unwrapProviderPayload(obj.data);
  if (obj.result !== undefined) return unwrapProviderPayload(obj.result);
  if (obj.output !== undefined) return unwrapProviderPayload(obj.output);

  const report = asRecord(obj.report);
  if (report && Object.keys(report).length > 2) {
    return { ...obj, report };
  }

  return body;
}

export function assessProviderPayload(body: unknown): PayloadAssessment {
  const unwrapped = unwrapProviderPayload(body);
  const obj = asRecord(unwrapped);
  if (!obj) {
    return { thin: typeof unwrapped === 'string' && unwrapped.length < 80, reason: 'short text' };
  }

  const report = asRecord(obj.report);
  const product =
    typeof obj.product === 'string'
      ? obj.product
      : typeof obj.name === 'string'
        ? obj.name
        : undefined;
  const repository =
    typeof obj.repository === 'string'
      ? obj.repository
      : typeof report?.repository === 'string'
        ? report.repository
        : undefined;

  const jsonLen = JSON.stringify(unwrapped).length;
  const keys = Object.keys(obj);
  const hasProof =
    Boolean(obj.proofRegistry || obj.proofRecord || report?.proofRegistry || report?.proofRecord);
  const summary =
    typeof report?.summary === 'string'
      ? report.summary
      : typeof obj.summary === 'string'
        ? obj.summary
        : '';
  const hasRichContent = Boolean(
    obj.content ||
      obj.analysis ||
      obj.answer ||
      obj.items ||
      obj.services ||
      obj.data ||
      (report && Object.keys(report).length > 4 && !hasProof)
  );

  if (hasRichContent && jsonLen > 400) {
    return { thin: false, productName: product, repositoryUrl: repository };
  }

  if (hasProof && keys.length <= 8 && jsonLen < 900) {
    return {
      thin: true,
      reason: 'receipt_or_proof_only',
      productName: product,
      repositoryUrl: repository,
    };
  }

  if (summary && summary.length < 140 && keys.length <= 6 && jsonLen < 700) {
    return {
      thin: true,
      reason: 'short_summary_only',
      productName: product,
      repositoryUrl: repository,
    };
  }

  return { thin: jsonLen < 120, productName: product, repositoryUrl: repository };
}
