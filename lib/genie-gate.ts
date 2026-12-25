import { userSaidYes } from "./domain/rules.ts";

export type ChatState = {
  pending_confirmation_id: string | null;
  pending_total: number | null;
  pending_needs_extra: boolean;
  pending_extra_confirmed: boolean;
  pending_shown_at: string | null;
  max_total: number | null;
  max_eta: number | null;
};

export const EMPTY_CHAT_STATE: ChatState = {
  pending_confirmation_id: null,
  pending_total: null,
  pending_needs_extra: false,
  pending_extra_confirmed: false,
  pending_shown_at: null,
  max_total: null,
  max_eta: null,
};

export function checkChatPriceLimit(maxTotal: number | null, cartTotal: number): string | null {
  if (maxTotal !== null && cartTotal > maxTotal) return "OVER_CHAT_LIMIT";
  return null;
}

export function checkChatEtaLimit(maxEta: number | null, cartEta: number | null): string | null {
  if (maxEta !== null && cartEta !== null && cartEta > maxEta) return "OVER_CHAT_ETA";
  return null;
}

export type PlaceGateDecision =
  | { ok: true; confirmation_id: string; confirmed_total?: number }
  | { ok: false; error: string; message: string; setExtraConfirmed?: boolean };

export function evaluatePlaceOrder(input: {
  state: ChatState;
  userMessage: string;
  previewCreatedThisTurn: boolean;
  currentCartTotal: number | null;
  currentCartEta?: number | null;
}): PlaceGateDecision {
  const { state, userMessage, previewCreatedThisTurn, currentCartTotal, currentCartEta = null } = input;

  if (previewCreatedThisTurn) {
    return {
      ok: false,
      error: "PREVIEW_JUST_CREATED",
      message: "A preview was created in this turn. Show the preview and wait for the user to reply yes in the next turn.",
    };
  }
  if (!state.pending_confirmation_id || !state.pending_shown_at) {
    return {
      ok: false,
      error: "NO_PREVIEW",
      message: "No preview has been shown yet. Call preview_order first and wait for yes.",
    };
  }
  if (!userSaidYes(userMessage, true)) {
    return {
      ok: false,
      error: "USER_DID_NOT_CONFIRM",
      message: "The user's latest message is not an explicit yes. Wait for the user to confirm.",
    };
  }
  if (currentCartTotal !== null && checkChatPriceLimit(state.max_total, currentCartTotal)) {
    return {
      ok: false,
      error: "OVER_CHAT_LIMIT",
      message: `Whole-order cart total ₹${currentCartTotal} exceeds your chat limit of ₹${state.max_total}. Offer to restore the previous quantity or suggest items that fit under ₹${state.max_total}.`,
    };
  }
  if (checkChatEtaLimit(state.max_eta, currentCartEta)) {
    return {
      ok: false,
      error: "OVER_CHAT_ETA",
      message: `Estimated delivery time ${currentCartEta} min exceeds your chat ETA limit of ${state.max_eta} min. Suggest faster alternatives.`,
    };
  }
  if (state.pending_needs_extra && !state.pending_extra_confirmed) {
    return {
      ok: false,
      error: "NEEDS_EXTRA_CONFIRM",
      setExtraConfirmed: true,
      message: `Order total is ₹${state.pending_total} (above ₹2000). Ask the user for a second explicit yes confirming ₹${state.pending_total}.`,
    };
  }
  return {
    ok: true,
    confirmation_id: state.pending_confirmation_id,
    confirmed_total: state.pending_needs_extra ? (state.pending_total ?? undefined) : undefined,
  };
}
