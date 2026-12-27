export function supportRecipient(address?: string, name?: string) {
  const id = address?.trim();
  const payee = name?.trim();
  if (!id || id.length > 100 || !/^[a-z0-9][a-z0-9._-]+@[a-z0-9][a-z0-9.-]+$/i.test(id)) return null;
  if (!payee || payee.length > 80 || !/^[\p{L}\p{M}\p{N} .&'()-]+$/u.test(payee)) return null;
  return { id, payee };
}
