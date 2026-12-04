import { describe, expect, it } from "vitest";
import { APPROVED_CHAT_MODEL, isApprovedChatModel } from "./approvedModel.js";
import { DEFAULT_CHAT_MODEL } from "./chatRequest.js";

describe("il modello approvato (UGOMKT-9)", () => {
  it("il default del codice è il modello approvato: cambiarne uno senza l'altro è un cambio non misurato", () => {
    expect(DEFAULT_CHAT_MODEL).toBe(APPROVED_CHAT_MODEL);
  });

  it("il confronto è esatto: né prefissi, né maiuscole, né spazi", () => {
    expect(isApprovedChatModel(APPROVED_CHAT_MODEL)).toBe(true);
    expect(isApprovedChatModel(`${APPROVED_CHAT_MODEL}:free`)).toBe(false);
    expect(isApprovedChatModel(APPROVED_CHAT_MODEL.toUpperCase())).toBe(false);
    expect(isApprovedChatModel(` ${APPROVED_CHAT_MODEL}`)).toBe(false);
    expect(isApprovedChatModel("")).toBe(false);
  });
});
