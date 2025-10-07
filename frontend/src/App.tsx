import React, { useState, useEffect } from 'react';
import { initializeApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  User,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  Firestore,
  setLogLevel,
  collection,
  onSnapshot,
  query,
  doc,
} from 'firebase/firestore';
import { LogOut, Loader2, Zap } from 'lucide-react'; // Using lucide-react for icons

// --- Global Variables (Provided by Canvas Environment) ---
// We must always check for the existence of these variables
declare const __app_id: string | undefined;
declare const __firebase_config: string | undefined;
declare const __initial_auth_token: string | undefined;

// Safely parse global config variables
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {};
const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : undefined;

// --- TypeScript Interface Definitions ---
interface Note {
  id: string;
  content: string;
  timestamp: number;
}

interface FirebaseState {
  db: Firestore | null;
  auth: Auth | null;
  currentUser: User | null;
  userId: string | null;
  isAuthReady: boolean;
}

// --- Main App Component ---

const App: React.FC = () => {
  const [notes, setNotes] = useState<Note[]>([]);
  const [newNoteContent, setNewNoteContent] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // State to hold Firebase instances and user info
  const [firebaseState, setFirebaseState] = useState<FirebaseState>({
    db: null,
    auth: null,
    currentUser: null,
    userId: null,
    isAuthReady: false,
  });

  const { db, auth, userId, isAuthReady } = firebaseState;
  const isReady = db && auth && isAuthReady;

  // --- 1. Firebase Initialization and Authentication ---
  useEffect(() => {
    // Fix 1: Change 'Debug' to 'debug' to fix TS2345
    setLogLevel('debug');

    // 1. Initialize Firebase App and Services
    const app: FirebaseApp = initializeApp(firebaseConfig);
    const firestore: Firestore = getFirestore(app);
    const authInstance: Auth = getAuth(app); // Note: Renamed to authInstance to be clearer in this local scope

    // 2. Initial Sign-In (Custom or Anonymous)
    const handleInitialAuth = async () => {
      try {
        if (initialAuthToken) {
          // Fix 2: 'auth' is now authInstance and is used here.
          await signInWithCustomToken(authInstance, initialAuthToken);
        } else {
          await signInAnonymously(authInstance);
        }
      } catch (error) {
        console.error('Firebase Auth Error:', error);
      }
    };

    // 3. Auth State Listener
    const unsubscribe = onAuthStateChanged(authInstance, (user) => {
      // Set the user and mark auth as ready
      const currentUserId = user ? user.uid : 'anonymous'; // Fallback ID for anonymous if needed, though user will be non-null after sign-in
      
      setFirebaseState((prev) => ({
        ...prev,
        db: firestore,
        auth: authInstance,
        currentUser: user,
        userId: currentUserId,
        isAuthReady: true,
      }));

      // Stop global loading state once auth is ready
      setIsLoading(false);
    });

    handleInitialAuth();

    // Cleanup listener on component unmount
    return () => unsubscribe();
    
    // Fix 3: Added firebaseConfig and initialAuthToken to the dependency array
  }, [firebaseConfig, initialAuthToken]); // <-- Fix for react-hooks/exhaustive-deps warning

  // --- 2. Firestore Real-time Data Listener ---
  useEffect(() => {
    if (!isReady || !userId || !db) return;

    // Define the public collection path
    // Path: /artifacts/{appId}/public/data/notes
    const notesCollectionRef = collection(db, 'artifacts', appId, 'public', 'data', 'notes');
    const q = query(notesCollectionRef);

    // Set up real-time listener
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const notesData: Note[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        notesData.push({
          id: doc.id,
          content: data.content,
          timestamp: data.timestamp,
        });
      });
      // Sort notes by timestamp (newest first)
      notesData.sort((a, b) => b.timestamp - a.timestamp);
      setNotes(notesData);
    }, (error) => {
      console.error("Firestore Snapshot Error:", error);
    });

    // Cleanup listener
    return () => unsubscribe();
  }, [isReady, db, userId]); // Dependencies include ready state, db, and userId

  // --- 3. Firestore Action: Add Note ---
  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isReady || !newNoteContent.trim() || !db) return;

    try {
      const notesCollectionRef = collection(db, 'artifacts', appId, 'public', 'data', 'notes');
      await addDoc(notesCollectionRef, {
        content: newNoteContent.trim(),
        timestamp: Date.now(),
        authorId: userId,
      });
      setNewNoteContent('');
    } catch (error) {
      console.error('Error adding document: ', error);
    }
  };

  // --- 4. Firestore Action: Delete Note (Optional for example) ---
  // const handleDeleteNote = async (id: string) => {
  //   if (!isReady || !db) return;
  //   try {
  //     const noteDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'notes', id);
  //     await deleteDoc(noteDocRef);
  //   } catch (error) {
  //     console.error('Error deleting document: ', error);
  //   }
  // };

  if (isLoading || !isReady) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50 p-4">
        <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
        <p className="mt-4 text-gray-600">Connecting to the database...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center p-4 sm:p-6 font-sans">
      <div className="w-full max-w-2xl bg-white shadow-xl rounded-xl p-6">
        
        {/* Header */}
        <div className="flex justify-between items-center mb-6 border-b pb-4">
          <h1 className="text-3xl font-extrabold text-indigo-600 flex items-center">
            <Zap className="w-7 h-7 mr-2 text-yellow-500" />
            Real-time Notes Board
          </h1>
          <div className="text-sm font-medium text-gray-500 flex items-center">
            <LogOut className="w-4 h-4 mr-1 text-gray-400" />
            User ID: <span className="ml-1 text-indigo-700 truncate">{userId}</span>
          </div>
        </div>

        {/* New Note Form */}
        <form onSubmit={handleAddNote} className="mb-8 p-4 bg-indigo-50 rounded-lg shadow-inner">
          <textarea
            className="w-full p-3 border border-indigo-200 rounded-lg focus:ring-indigo-500 focus:border-indigo-500 transition duration-150 resize-none text-gray-700"
            rows={3}
            placeholder="Write a new public note here..."
            value={newNoteContent}
            onChange={(e) => setNewNoteContent(e.target.value)}
            required
          />
          <button
            type="submit"
            className="mt-3 w-full px-4 py-2 bg-indigo-600 text-white font-semibold rounded-lg shadow-md hover:bg-indigo-700 transition duration-200 ease-in-out transform hover:scale-[1.01] disabled:bg-indigo-400"
            disabled={!newNoteContent.trim() || !isReady}
          >
            Post Note
          </button>
        </form>

        {/* Notes List */}
        <h2 className="text-2xl font-bold text-gray-700 mb-4 border-b pb-2">Public Notes ({notes.length})</h2>
        <div className="space-y-4">
          {notes.length === 0 ? (
            <p className="text-center text-gray-500 italic p-4 bg-gray-100 rounded-lg">No notes yet. Be the first to post!</p>
          ) : (
            notes.map((note) => (
              <div key={note.id} className="p-4 bg-white border border-gray-200 rounded-lg shadow-sm hover:shadow-md transition duration-150">
                <p className="text-gray-800 break-words mb-2">{note.content}</p>
                <div className="text-xs text-gray-400">
                  {new Date(note.timestamp).toLocaleTimeString()} on {new Date(note.timestamp).toLocaleDateString()}
                  {/* Optional: Show author ID
                  <span className="ml-3">Author: {note.authorId === userId ? 'You' : note.authorId}</span> */}
                </div>
              </div>
            ))
          )}
        </div>
        
      </div>
      <footer className="mt-6 text-sm text-gray-400">
        App ID: {appId}
      </footer>
    </div>
  );
};

export default App;
