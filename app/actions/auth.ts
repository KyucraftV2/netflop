"use server";

import { signIn } from "@/auth";
import { OIDC_PROVIDER_ID } from "@/lib/oidc";
import { safeNextPath } from "@/lib/utils";

export async function loginWithOidc(formData?: FormData): Promise<void> {
  const next = safeNextPath(formData?.get("next"));
  await signIn(OIDC_PROVIDER_ID, { redirectTo: next });
}
