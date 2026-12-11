import type { Collection } from "@trainio/core/docs";
import { fromFirestore, toFirestore } from "@trainio/core/firestore";
import type { Remote } from "@trainio/core/sync-engine";
import {
  collection,
  doc,
  getDocsFromServer,
  limit,
  onSnapshot,
  query,
  Timestamp,
  writeBatch,
  type Firestore,
} from "firebase/firestore";

const millisOf = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : null);

/** The account at `users/{uid}/{collection}/{id}`, in the shape `legacy/js/store.js` writes. */
export function firestoreRemote(db: Firestore): Remote {
  const ref = (uid: string, c: Collection) => collection(db, "users", uid, c);
  return {
    isEmpty: async (uid) => {
      const snaps = await Promise.all(
        (["exercises", "plans", "workouts"] as const).map((c) =>
          getDocsFromServer(query(ref(uid, c), limit(1))),
        ),
      );
      return snaps.every((x) => x.empty);
    },
    write: (uid, ops) => {
      const batch = writeBatch(db);
      for (const { collection: c, id, fields } of ops) {
        const target = doc(ref(uid, c), id);
        if (fields)
          batch.set(
            target,
            toFirestore(fields, (ms) => Timestamp.fromMillis(ms)),
          );
        else batch.delete(target);
      }
      return batch.commit();
    },
    listen: (uid, c, onSnap, onError) =>
      onSnapshot(
        ref(uid, c),
        (snap) =>
          onSnap({
            changes: snap.docChanges().map((change) => ({
              id: change.doc.id,
              fields: change.type === "removed" ? null : fromFirestore(change.doc.data(), millisOf),
            })),
            ids: snap.docs.map((d) => d.id),
            fromCache: snap.metadata.fromCache,
          }),
        onError,
      ),
  };
}
