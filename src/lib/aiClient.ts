import type { AiProxyResponse, ChatContextPayload } from "@/types";
import { getFirebaseAuth } from "@/lib/firebase";

export interface GroqProxyMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface GroqProxyRequestBody {
  messages: GroqProxyMessage[];
  systemPrompt: string;
  userId: string;
  context?: ChatContextPayload;
}

export async function callGroqProxy(
  body: GroqProxyRequestBody
): Promise<AiProxyResponse> {
  const user = getFirebaseAuth().currentUser;
  if (!user) {
    throw new Error("You must be signed in to use NEXORA AI.");
  }
  const idToken = await user.getIdToken();
  const res = await fetch("/api/groq", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let message = "AI service is temporarily unavailable. Please try again in a moment.";
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload.error) {
        message = payload.error;
      }
    } catch {
      // use default message
    }
    throw new Error(message);
  }
  return (await res.json()) as AiProxyResponse;
}
