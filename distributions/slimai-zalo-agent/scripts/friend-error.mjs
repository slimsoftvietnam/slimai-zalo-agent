export function classifyFriendError(error) {
  const code = Number(error?.code), message = String(error?.message || '').trim();
  if (code === 231 && /^Block friend request from phone number\.?$/i.test(message)) {
    return { classification: 'recipient_source_refused', recipientOnly: true, retryAllowed: false,
      note: 'Server refused this source for this invitation. Do not change source or retry recipient; not proof of an account-wide lock.' };
  }
  return { classification: code === 120 ? 'account_review' : 'unclassified_review', recipientOnly: false, retryAllowed: false };
}
