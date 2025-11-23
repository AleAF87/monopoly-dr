// 🔧 CONFIGURAÇÃO DO FIREBASE - ALTERE ESTES VALORES!
const firebaseConfig = {
    apiKey: "AIzaSyDyWQcNbpzC9yIe63x6_B3oDCuxdhHxUPc",
    authDomain: "monopoly-dr.firebaseapp.com",
    databaseURL: "https://monopoly-dr-default-rtdb.firebaseio.com/",
    projectId: "monopoly-dr",
    storageBucket: "monopoly-dr.appspot.com",
    messagingSenderId: "543916741243",
    appId: "1:543916741243:web:b0bad433a58f5aafadc8de"
};

// Inicializar Firebase
try {
    if (!firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
    }
    console.log('✅ Firebase configurado com sucesso');
} catch (error) {
    console.error('❌ Erro ao configurar Firebase:', error);
}

const auth = firebase.auth();
const database = firebase.database();