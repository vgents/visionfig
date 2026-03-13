/** Tokens base cobrados por design gerado */
const TOKEN_BASE_PER_DESIGN = 500;
/** 300 tokens de API = 20 unidades do cliente */
const TOKEN_RATE_PER_API_TOKEN = 20 / 300;
/** Taxa fixa de serviço por tela (R$) */
export const SERVICE_FEE_BRL = 6.0;

// Preços Gemini 1.5 Pro
const GEMINI_INPUT_USD_PER_TOKEN = 3.5 / 1_000_000;
const GEMINI_OUTPUT_USD_PER_TOKEN = 10.5 / 1_000_000;
const USD_TO_BRL = 5.8;

/** Total de tokens do cliente a cobrar por um design */
export function tokensChargedForDesign(inputTokens: number, outputTokens: number): number {
  const apiTokens = (inputTokens || 0) + (outputTokens || 0);
  return Math.ceil(TOKEN_BASE_PER_DESIGN + apiTokens * TOKEN_RATE_PER_API_TOKEN);
}

/** Custo estimado em BRL dos tokens consumidos (Gemini 1.5 Pro) */
export function tokenCostBrl(inputTokens: number, outputTokens: number): number {
  const costUsd =
    (inputTokens || 0) * GEMINI_INPUT_USD_PER_TOKEN +
    (outputTokens || 0) * GEMINI_OUTPUT_USD_PER_TOKEN;
  return costUsd * USD_TO_BRL;
}

/** Valor total a debitar do usuário: custo real dos tokens + taxa de serviço R$ 6 */
export function amountToDebitBrl(inputTokens: number, outputTokens: number): number {
  return Math.round((tokenCostBrl(inputTokens, outputTokens) + SERVICE_FEE_BRL) * 100) / 100;
}
