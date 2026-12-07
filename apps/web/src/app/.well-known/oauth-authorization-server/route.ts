import {
  buildServerMetadata,
  open,
  answerPreflight,
} from "@/lib/auth/oauth-http";

// Where an agent finds out how to connect: the places to send a person and to swap what they allowed for a token
export const GET = (request: Request) => open(buildServerMetadata(request));
export const OPTIONS = answerPreflight;
