// Variáveis globais
let currentUser = null;

// Elementos da interface
const loginScreen = document.getElementById('loginScreen');
const gameScreen = document.getElementById('gameScreen');
const loginBtn = document.getElementById('loginBtn');
const createAccountBtn = document.getElementById('createAccountBtn');
const createAccountForm = document.getElementById('createAccountForm');
const confirmCreateAccountBtn = document.getElementById('confirmCreateAccountBtn');
const cancelCreateAccountBtn = document.getElementById('cancelCreateAccountBtn');
const userInfo = document.getElementById('userInfo');
const loadingSpinner = document.getElementById('loadingSpinner');

// Inicializar autenticação
function initAuth() {
    // Configurar observador de autenticação
    auth.onAuthStateChanged((user) => {
        hideLoading();
        
        if (user) {
            console.log('✅ Usuário logado:', user.email);
            currentUser = user;
            showGameScreen();
        } else {
            console.log('🔐 Usuário deslogado');
            currentUser = null;
            showLoginScreen();
        }
    });

    // Configurar botões
    loginBtn.addEventListener('click', signInWithGoogle);
    createAccountBtn.addEventListener('click', showCreateAccountForm);
    confirmCreateAccountBtn.addEventListener('click', createAccountWithEmail);
    cancelCreateAccountBtn.addEventListener('click', hideCreateAccountForm);
}

// Login com Google
function signInWithGoogle() {
    showLoading('Entrando com Google...');
    
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.addScope('profile');
    provider.addScope('email');
    
    auth.signInWithPopup(provider)
        .then((result) => {
            console.log('✅ Login Google bem-sucedido');
            createUserProfile(result.user);
        })
        .catch((error) => {
            hideLoading();
            showError('Erro no login Google: ' + error.message);
            console.error('❌ Erro no login Google:', error);
        });
}

// Criar conta com email
function createAccountWithEmail() {
    const email = document.getElementById('newEmail').value;
    const password = document.getElementById('newPassword').value;
    const displayName = document.getElementById('displayName').value;

    if (!email || !password || !displayName) {
        showError('Preencha todos os campos!');
        return;
    }

    if (password.length < 6) {
        showError('A senha deve ter pelo menos 6 caracteres!');
        return;
    }

    showLoading('Criando conta...');

    auth.createUserWithEmailAndPassword(email, password)
        .then((userCredential) => {
            // Atualizar display name
            return userCredential.user.updateProfile({
                displayName: displayName
            });
        })
        .then(() => {
            console.log('✅ Conta criada com sucesso');
            hideCreateAccountForm();
            createUserProfile(auth.currentUser);
        })
        .catch((error) => {
            hideLoading();
            showError('Erro ao criar conta: ' + error.message);
            console.error('❌ Erro ao criar conta:', error);
        });
}

// Criar perfil do usuário no banco de dados
function createUserProfile(user) {
    const userRef = database.ref('users/' + user.uid);
    
    userRef.set({
        name: user.displayName || user.email,
        email: user.email,
        createdAt: firebase.database.ServerValue.TIMESTAMP,
        lastLogin: firebase.database.ServerValue.TIMESTAMP
    })
    .then(() => {
        console.log('✅ Perfil do usuário criado/atualizado');
        hideLoading();
    })
    .catch((error) => {
        console.error('❌ Erro ao criar perfil:', error);
        hideLoading();
    });
}

// Mostrar formulário de criar conta
function showCreateAccountForm() {
    createAccountForm.style.display = 'block';
    createAccountBtn.style.display = 'none';
}

// Ocultar formulário de criar conta
function hideCreateAccountForm() {
    createAccountForm.style.display = 'none';
    createAccountBtn.style.display = 'block';
    
    // Limpar campos
    document.getElementById('newEmail').value = '';
    document.getElementById('newPassword').value = '';
    document.getElementById('displayName').value = '';
}

// Mostrar tela de login
function showLoginScreen() {
    loginScreen.classList.add('active');
    gameScreen.classList.remove('active');
    userInfo.innerHTML = '';
}

// Mostrar tela do jogo
function showGameScreen() {
    loginScreen.classList.remove('active');
    gameScreen.classList.add('active');
    
    // Atualizar informações do usuário
    if (currentUser) {
        userInfo.innerHTML = `
            <div class="user-avatar">${currentUser.displayName ? currentUser.displayName.charAt(0).toUpperCase() : currentUser.email.charAt(0).toUpperCase()}</div>
            <span>${currentUser.displayName || currentUser.email}</span>
            <button class="btn btn-danger" id="logoutBtn" style="margin-left: 10px; padding: 5px 10px; font-size: 0.8rem;">
                <i class="fas fa-sign-out-alt"></i> Sair
            </button>
        `;
        
        document.getElementById('logoutBtn').addEventListener('click', signOut);
    }
}

// Logout
function signOut() {
    showLoading('Saindo...');
    auth.signOut()
        .then(() => {
            console.log('✅ Logout realizado');
            hideLoading();
        })
        .catch((error) => {
            console.error('❌ Erro no logout:', error);
            hideLoading();
        });
}

// Mostrar loading
function showLoading(message = 'Carregando...') {
    loadingSpinner.style.display = 'flex';
    loadingSpinner.querySelector('p').textContent = message;
}

// Ocultar loading
function hideLoading() {
    loadingSpinner.style.display = 'none';
}

// Mostrar mensagem de erro
function showError(message) {
    // Remover mensagens anteriores
    const existingError = document.querySelector('.error-message');
    if (existingError) existingError.remove();
    
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-message';
    errorDiv.innerHTML = `<i class="fas fa-exclamation-circle"></i> ${message}`;
    
    loginScreen.querySelector('.login-box').prepend(errorDiv);
    
    // Auto-remover após 5 segundos
    setTimeout(() => {
        errorDiv.remove();
    }, 5000);
}

// Mostrar mensagem de sucesso
function showSuccess(message) {
    const existingSuccess = document.querySelector('.success-message');
    if (existingSuccess) existingSuccess.remove();
    
    const successDiv = document.createElement('div');
    successDiv.className = 'success-message';
    successDiv.innerHTML = `<i class="fas fa-check-circle"></i> ${message}`;
    
    loginScreen.querySelector('.login-box').prepend(successDiv);
    
    setTimeout(() => {
        successDiv.remove();
    }, 5000);
}