
console.log("--- FIREBASE ENV VARS DEBUG ---");
console.log("API_KEY:", process.env.NEXT_PUBLIC_FIREBASE_API_KEY ? "Set (starts with " + process.env.NEXT_PUBLIC_FIREBASE_API_KEY.substring(0, 5) + ")" : "MISSING");
console.log("AUTH_DOMAIN:", process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "MISSING");
console.log("PROJECT_ID:", process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "MISSING");
console.log("--- END DEBUG ---");
