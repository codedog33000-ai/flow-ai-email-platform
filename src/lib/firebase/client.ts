import {
  ref,
  onValue,
  push,
  set,
  update,
  remove,
  get,
  query,
  orderByChild,
  limitToLast,
  type DatabaseReference,
  type Unsubscribe,
} from "firebase/database";
import { getFirebaseDatabase } from "./config";
import type { Thread, Message, QueueItem, Shipment } from "@/types";

// Get database reference
function getRef(path: string): DatabaseReference {
  return ref(getFirebaseDatabase(), path);
}

// User paths
export function getUserPath(userId: string, subPath?: string): string {
  return subPath ? `users/${userId}/${subPath}` : `users/${userId}`;
}

// Real-time subscription helpers
export function subscribeToThreads(
  userId: string,
  callback: (threads: Thread[]) => void
): Unsubscribe {
  const threadsRef = getRef(getUserPath(userId, "threads"));
  return onValue(threadsRef, (snapshot) => {
    const data = snapshot.val();
    const threads: Thread[] = data
      ? Object.entries(data).map(([id, thread]) => ({
          ...(thread as Thread),
          id,
        }))
      : [];
    // Sort by lastMessageAt descending
    threads.sort((a, b) => b.lastMessageAt - a.lastMessageAt);
    callback(threads);
  });
}

export function subscribeToMessages(
  userId: string,
  threadId: string,
  callback: (messages: Message[]) => void
): Unsubscribe {
  const messagesQuery = query(
    getRef(getUserPath(userId, "messages")),
    orderByChild("threadId")
  );

  return onValue(messagesQuery, (snapshot) => {
    const data = snapshot.val();
    const messages: Message[] = data
      ? Object.entries(data)
          .map(([id, msg]) => ({ ...(msg as Message), id }))
          .filter((m) => m.threadId === threadId)
          .sort((a, b) => a.timestamp - b.timestamp)
      : [];
    callback(messages);
  });
}

export function subscribeToQueue(
  userId: string,
  callback: (items: QueueItem[]) => void
): Unsubscribe {
  const queueRef = getRef(getUserPath(userId, "queue"));
  return onValue(queueRef, (snapshot) => {
    const data = snapshot.val();
    const items: QueueItem[] = data
      ? Object.entries(data).map(([id, item]) => ({
          ...(item as QueueItem),
          id,
        }))
      : [];
    // Sort by createdAt ascending (oldest first)
    items.sort((a, b) => a.createdAt - b.createdAt);
    callback(items);
  });
}

export function subscribeToShipments(
  userId: string,
  callback: (shipments: Shipment[]) => void
): Unsubscribe {
  const shipmentsRef = getRef(`shipments/${userId}`);
  return onValue(shipmentsRef, (snapshot) => {
    const data = snapshot.val();
    const shipments: Shipment[] = data
      ? Object.entries(data).map(([id, shipment]) => ({
          ...(shipment as Shipment),
          id,
        }))
      : [];
    // Sort by createdAt descending
    shipments.sort((a, b) => b.createdAt - a.createdAt);
    callback(shipments);
  });
}

// CRUD operations
export async function createThread(
  userId: string,
  thread: Omit<Thread, "id">
): Promise<string> {
  const threadsRef = getRef(getUserPath(userId, "threads"));
  const newRef = push(threadsRef);
  await set(newRef, thread);
  return newRef.key!;
}

export async function updateThread(
  userId: string,
  threadId: string,
  updates: Partial<Thread>
): Promise<void> {
  const threadRef = getRef(getUserPath(userId, `threads/${threadId}`));
  await update(threadRef, updates);
}

export async function createMessage(
  userId: string,
  message: Omit<Message, "id">
): Promise<string> {
  const messagesRef = getRef(getUserPath(userId, "messages"));
  const newRef = push(messagesRef);
  await set(newRef, message);
  return newRef.key!;
}

export async function addToQueue(
  userId: string,
  item: Omit<QueueItem, "id">
): Promise<string> {
  const queueRef = getRef(getUserPath(userId, "queue"));
  const newRef = push(queueRef);
  await set(newRef, item);
  return newRef.key!;
}

export async function updateQueueItem(
  userId: string,
  itemId: string,
  updates: Partial<QueueItem>
): Promise<void> {
  const itemRef = getRef(getUserPath(userId, `queue/${itemId}`));
  await update(itemRef, updates);
}

export async function removeFromQueue(
  userId: string,
  itemId: string
): Promise<void> {
  const itemRef = getRef(getUserPath(userId, `queue/${itemId}`));
  await remove(itemRef);
}

export async function moveToDeadLetterQueue(
  userId: string,
  item: QueueItem
): Promise<void> {
  const dlqRef = getRef(getUserPath(userId, `dlq/${item.id}`));
  await set(dlqRef, { ...item, failedAt: Date.now() });
  await removeFromQueue(userId, item.id);
}

export async function createShipment(
  userId: string,
  shipment: Omit<Shipment, "id">
): Promise<string> {
  const shipmentsRef = getRef(`shipments/${userId}`);
  const newRef = push(shipmentsRef);
  await set(newRef, shipment);
  return newRef.key!;
}

export async function updateShipment(
  userId: string,
  shipmentId: string,
  updates: Partial<Shipment>
): Promise<void> {
  const shipmentRef = getRef(`shipments/${userId}/${shipmentId}`);
  await update(shipmentRef, { ...updates, updatedAt: Date.now() });
}

export async function getShipment(
  userId: string,
  shipmentId: string
): Promise<Shipment | null> {
  const shipmentRef = getRef(`shipments/${userId}/${shipmentId}`);
  const snapshot = await get(shipmentRef);
  return snapshot.exists() ? { ...snapshot.val(), id: shipmentId } : null;
}

// Store email credentials (encrypted)
export async function storeCredentials(
  userId: string,
  provider: "outlook" | "gmail",
  credentials: {
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
    email: string;
  }
): Promise<void> {
  const credRef = getRef(getUserPath(userId, `credentials/${provider}`));
  await set(credRef, {
    ...credentials,
    lastRefresh: Date.now(),
  });
}

export async function getCredentials(
  userId: string,
  provider: "outlook" | "gmail"
): Promise<{
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  email: string;
  lastRefresh: number;
} | null> {
  const credRef = getRef(getUserPath(userId, `credentials/${provider}`));
  const snapshot = await get(credRef);
  return snapshot.exists() ? snapshot.val() : null;
}
