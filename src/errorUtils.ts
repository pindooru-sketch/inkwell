import { auth } from './firebase';
import { FirestoreErrorInfo, OperationType } from './types';

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errorCode = (error as any)?.code;
  const errorMessage = error instanceof Error ? error.message : String(error);

  let userFriendlyMessage = "An unexpected database error occurred.";

  if (errorCode === 'permission-denied') {
    userFriendlyMessage = "You don't have permission to perform this action. Please make sure you're signed in correctly.";
  } else if (errorCode === 'not-found') {
    userFriendlyMessage = "The requested information could not be found.";
  } else if (errorCode === 'already-exists') {
    userFriendlyMessage = "This item already exists in our records.";
  } else if (errorCode === 'resource-exhausted') {
    userFriendlyMessage = "Our database is currently at capacity. Please try again later.";
  } else if (errorCode === 'unavailable') {
    userFriendlyMessage = "The database is temporarily unavailable. Please check your internet connection.";
  } else if (errorCode === 'failed-precondition') {
    userFriendlyMessage = "The operation could not be completed due to a system requirement (e.g., a missing index).";
  }

  // Add context based on operation type
  const action = {
    [OperationType.CREATE]: "creating",
    [OperationType.UPDATE]: "updating",
    [OperationType.DELETE]: "deleting",
    [OperationType.LIST]: "loading",
    [OperationType.GET]: "fetching",
    [OperationType.WRITE]: "saving",
  }[operationType] || "processing";

  const finalMessage = `Error ${action} data: ${userFriendlyMessage}`;

  const errInfo: FirestoreErrorInfo = {
    error: errorMessage,
    errorCode,
    userFriendlyMessage: finalMessage,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  
  console.error('Firestore Error Details:', JSON.stringify(errInfo));
  
  // We throw the JSON string as required by the spec, but we can also log the friendly message
  throw new Error(JSON.stringify(errInfo));
}
