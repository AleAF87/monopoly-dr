// js/game.js
// ----------
// Mantive e estendi seu código original. Novas funcionalidades:
// - pending notifications (pending/{playerId}/{pendingId})
// - aceitar/recusar pendings (aplica transação quando aceita)
// - gerenciar jogadores: editar, deletar, reset
// - aba "Banqueiro" aparece apenas para o banqueiro
//
// IMPORTANTE: este arquivo espera que auth.js e firebase-config.js
// já tenham definido `auth` e `database` e que initAuth() seja chamado
// (auth.js já faz o onAuthStateChanged)


// --------------------- variáveis globais do jogo (preservadas) ---------------------
let currentPlayer = null;
let players = {};
let transactions = [];
let bankerId = null;

// --------------------- Sistema de Sons ---------------------
function playCoinSound() {
    try {
        const sound = document.getElementById('coinSound');
        if (sound) {
            sound.currentTime = 0;
            sound.play().catch(e => {
                console.log('❌ Erro ao reproduzir som de moedas:', e);
                // Tenta o fallback
                playFallbackSound('coinSoundFallback');
            });
        }
    } catch (error) {
        console.log('❌ Erro no sistema de som:', error);
    }
}

function playCashRegisterSound() {
    try {
        const sound = document.getElementById('cashRegisterSound');
        if (sound) {
            sound.currentTime = 0;
            sound.play().catch(e => {
                console.log('❌ Erro ao reproduzir som de caixa registradora:', e);
                // Tenta o fallback
                playFallbackSound('cashRegisterSoundFallback');
            });
        }
    } catch (error) {
        console.log('❌ Erro no sistema de som:', error);
    }
}

function playErrorSound() {
    try {
        const sound = document.getElementById('errorSound');
        if (sound) {
            sound.currentTime = 0;
            sound.play();
        }
    } catch (error) {
        console.log('❌ Erro no sistema de som de erro:', error);
    }
}

function playFallbackSound(soundId) {
    try {
        const sound = document.getElementById(soundId);
        if (sound) {
            sound.currentTime = 0;
            sound.play();
        }
    } catch (error) {
        console.log('❌ Erro ao reproduzir som fallback:', error);
    }
}

// Função para verificar se os sons estão carregados
function checkSoundsLoaded() {
    const sounds = [
        'coinSound', 
        'cashRegisterSound', 
        'errorSound',
        'coinSoundFallback',
        'cashRegisterSoundFallback'
    ];
    
    sounds.forEach(soundId => {
        const sound = document.getElementById(soundId);
        if (sound) {
            console.log(`🔊 ${soundId}:`, sound.readyState === 4 ? '✅ Carregado' : '❌ Não carregado');
        }
    });
}

// Elementos da interface do jogo (preservados)
const playerBalance = document.getElementById('playerBalance');
const transactionHistory = document.getElementById('transactionHistory');
const playersList = document.getElementById('playersList');
const bankSection = document.getElementById('bankSection');
const addPlayerForm = document.getElementById('addPlayerForm');
const playerToPlayerForm = document.getElementById('playerToPlayerForm');
const bankToPlayerForm = document.getElementById('bankToPlayerForm');
const chargePlayerForm = document.getElementById('chargePlayerForm');
const notificationsList = document.getElementById('notificationsList');
const bankerTab = document.getElementById('bankerTab');
const bankerContent = document.getElementById('bankerContent');
const resetGameBtn = document.getElementById('resetGameBtn');

console.log('🎮 game.js carregado');

// --------------------- Variáveis globais para o novo sistema ---------------------
let selectedDestination = null;
let transferAmount = 0;

// --------------------- Inicialização do jogo (ATUALIZADA) ---------------------
function initGame() {
    console.log('🎮 Inicializando jogo...');

    // Verificar sons
    setTimeout(() => {
        checkSoundsLoaded();
    }, 1000);
    
    // Configurar tabs
    initTabs();

    // Remover event listeners anteriores
    removeEventListeners();

    if (document.getElementById('addPlayerBtn')) {
        document.getElementById('addPlayerBtn').onclick = handleAddPlayer;
    }
    
    // Configurar form de adicionar jogador
    if (addPlayerForm) {
        addPlayerForm.addEventListener('submit', handleAddPlayer);
    }

    // Configurar outros forms
    if (bankToPlayerForm) bankToPlayerForm.addEventListener('submit', requestBankTransfer);
    if (chargePlayerForm) chargePlayerForm.addEventListener('submit', requestChargePlayer);

    // Configurar botão de reset
    if (resetGameBtn) {
        const newResetBtn = resetGameBtn.cloneNode(true);
        resetGameBtn.parentNode.replaceChild(newResetBtn, resetGameBtn);
        document.getElementById('resetGameBtn').addEventListener('click', handleResetGame);
    }

    // Configurar sistema de transferência visual
    initTransferSystem();

    // NOVO: Configurar sistema do banqueiro
    initBankerSystem();

    // Configurar calculadoras
    const bta = document.getElementById('bankToPlayerAmount');
    if (bta) bta.addEventListener('input', updateBankTransferCalculator);
    const ca = document.getElementById('chargeAmount');
    if (ca) ca.addEventListener('input', updateChargeCalculator);

    if (currentUser) {
        console.log('👤 Usuário logado, carregando dados...');
        loadGameData();
    }
}

// CORREÇÃO: Função para adicionar jogador (ÚNICA)
function handleAddPlayer(e) {
    e.preventDefault(); // IMPEDIR o comportamento padrão do formulário
    console.log('📝 Submetendo formulário de adicionar jogador...');
    
    const nameInput = document.getElementById('newPlayerName');
    const name = nameInput.value.trim();
    
    console.log('🔍 Debug - Nome do jogador:', name);
    console.log('🔍 Debug - Usuário atual:', currentUser ? currentUser.uid : 'Nenhum');
    
    if (!name) {
        showError('Digite um nome para o jogador!');
        return;
    }

    // Verificar duplicados
    for (const playerId in players) {
        if (players[playerId].name.toLowerCase() === name.toLowerCase()) {
            showError('Já existe um jogador com este nome!');
            return;
        }
    }

    showLoading('Adicionando jogador...');
    
    const newPlayer = {
        name: name,
        balance: 1500,
        userId: currentUser ? currentUser.uid : null,
        createdAt: firebase.database.ServerValue.TIMESTAMP
    };
    
    console.log('📤 Enviando para Firebase:', newPlayer);
    
    database.ref('players').push(newPlayer)
        .then(result => {
            console.log('✅ Jogador adicionado com ID:', result.key);
            hideLoading();
            nameInput.value = ''; // Limpar campo
            showSuccess('Jogador adicionado com sucesso!');
        })
        .catch(err => {
            console.error('❌ Erro Firebase ao adicionar jogador:', err);
            hideLoading();
            showError('Erro ao adicionar jogador: ' + err.message);
        });
}

// NOVO: Sistema de transferência visual
function initTransferSystem() {
    console.log('💰 Inicializando sistema de transferência visual...');
    
    // Configurar botões de valor
    document.querySelectorAll('.btn-amount').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const amount = parseInt(e.target.getAttribute('data-amount'));
            updateTransferAmount(amount);
        });
    });

    // Configurar botão limpar
    const clearBtn = document.getElementById('clearAmountBtn');
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            transferAmount = 0;
            updateTransferDisplay();
        });
    }

    // Configurar botão de transferir
    const transferBtn = document.getElementById('transferBtn');
    if (transferBtn) {
        transferBtn.addEventListener('click', handleVisualTransfer);
    }
}

// NOVO: Atualizar destinos de transferência
// NOVO: Atualizar destinos de transferência (CORRIGIDO)
function updateTransferDestinations() {
    const container = document.getElementById('transferDestinations');
    if (!container) return;

    container.innerHTML = '';

    // CORREÇÃO: Adicionar banco como opção SEPARADA do banqueiro
    const bankCard = document.createElement('div');
    bankCard.className = 'player-mini-card banker-card';
    bankCard.setAttribute('data-player-id', 'BANK'); // ID especial para o banco
    bankCard.innerHTML = `
        <div class="player-mini-avatar">🏦</div>
        <div class="player-mini-name">Banco</div>
    `;
    bankCard.addEventListener('click', () => selectDestination('BANK', bankCard));
    container.appendChild(bankCard);

    // Adicionar jogadores (excluindo o próprio jogador)
    for (const playerId in players) {
        if (playerId === currentPlayer?.id) continue;

        const player = players[playerId];
        const playerCard = document.createElement('div');
        playerCard.className = `player-mini-card ${playerId === bankerId ? 'banker-card' : ''}`;
        playerCard.setAttribute('data-player-id', playerId);
        playerCard.innerHTML = `
            <div class="player-mini-avatar">${player.name.charAt(0).toUpperCase()}</div>
            <div class="player-mini-name">${player.name}${playerId === bankerId ? ' (Banqueiro)' : ''}</div>
        `;
        playerCard.addEventListener('click', () => selectDestination(playerId, playerCard));
        container.appendChild(playerCard);
    }

    console.log('🎯 Destinos de transferência atualizados');
}

// NOVO: Selecionar destino
function selectDestination(playerId, element) {
    // Remover seleção anterior
    document.querySelectorAll('.player-mini-card').forEach(card => {
        card.classList.remove('selected');
    });

    // Selecionar novo destino
    selectedDestination = playerId;
    element.classList.add('selected');

    console.log('🎯 Destino selecionado:', playerId);
    updateTransferButtonState();
}

// NOVO: Atualizar valor da transferência
function updateTransferAmount(change) {
    const newAmount = transferAmount + change;
    
    // Validar limites
    if (newAmount < 0) {
        transferAmount = 0;
    } else if (newAmount > (currentPlayer?.balance || 0)) {
        showError('Valor excede seu saldo disponível!');
        return;
    } else {
        transferAmount = newAmount;
    }

    updateTransferDisplay();
    updateTransferButtonState();
}

// NOVO: Atualizar display do valor
function updateTransferDisplay() {
    const amountValue = document.getElementById('transferAmountValue');
    const clearBtn = document.getElementById('clearAmountBtn');
    const transferValue = document.getElementById('transferValue');
    const newBalance = document.getElementById('newBalance');

    if (amountValue) {
        amountValue.textContent = `R$ ${transferAmount}`;
        amountValue.style.color = transferAmount > 0 ? 'var(--success)' : '#95a5a6';
    }

    if (clearBtn) {
        clearBtn.style.display = transferAmount > 0 ? 'block' : 'none';
    }

    if (transferValue) {
        transferValue.textContent = transferAmount;
    }

    if (newBalance && currentPlayer) {
        const newBal = currentPlayer.balance - transferAmount;
        newBalance.textContent = Math.max(0, newBal);
    }
}

// NOVO: Atualizar estado do botão de transferir
function updateTransferButtonState() {
    const transferBtn = document.getElementById('transferBtn');
    if (!transferBtn) return;

    const isValid = selectedDestination && transferAmount > 0 && transferAmount <= (currentPlayer?.balance || 0);
    
    transferBtn.disabled = !isValid;
    
    if (isValid) {
        transferBtn.innerHTML = `<i class="fas fa-paper-plane"></i> Enviar R$ ${transferAmount}`;
    } else {
        transferBtn.innerHTML = `<i class="fas fa-paper-plane"></i> Enviar Transferência`;
    }
}

// NOVO: Handler para transferência visual (CORRIGIDO)
function handleVisualTransfer() {
    if (!selectedDestination || transferAmount <= 0) {
        showError('Selecione um destino e um valor válido!');
        return;
    }

    if (!currentPlayer) {
        showError('Você precisa ter um personagem vinculado!');
        return;
    }

    if (transferAmount > currentPlayer.balance) {
        showError('Saldo insuficiente para esta transferência!');
        return;
    }

    // CORREÇÃO: Lógica separada para banco vs jogador banqueiro
    if (selectedDestination === 'BANK') {
        // Pagamento para o BANCO (instituição)
        const pendingRef = database.ref(`pending/${bankerId}`).push(); // Banco recebe via banqueiro
        const pendingObj = {
            type: 'bank_payment', // NOVO tipo para pagamento ao banco
            amount: transferAmount,
            fromPlayer: currentPlayer.id,
            fromName: currentPlayer.name,
            toPlayer: 'BANK', // Destino é o banco
            toName: 'Banco',
            description: `${currentPlayer.name} pagou R$ ${transferAmount} para o banco`,
            timestamp: Date.now()
        };
        
        pendingRef.set(pendingObj)
            .then(() => {
                showSuccess(`Pagamento de R$ ${transferAmount} enviado para o banco!`);
                resetTransferForm();
            })
            .catch(err => {
                console.error('Erro criando pending bank payment:', err);
                showError('Erro ao enviar pagamento.');
            });
    } else if (selectedDestination === bankerId) {
        // Transferência para o JOGADOR BANQUEIRO (como jogador, não como banco)
        requestTransferToPlayerVisual(selectedDestination, transferAmount, true);
    } else {
        // Transferência normal para jogador
        requestTransferToPlayerVisual(selectedDestination, transferAmount, false);
    }
}

// NOVO: Função auxiliar para transferência visual (ATUALIZADA)
function requestTransferToPlayerVisual(toPlayerId, amount, isToBanker = false) {
    const pendingRef = database.ref(`pending/${toPlayerId}`).push();
    const toPlayer = players[toPlayerId];
    const description = isToBanker 
        ? `${currentPlayer.name} pagou R$ ${amount} para ${toPlayer.name} (Banqueiro)`
        : `${currentPlayer.name} enviou R$ ${amount} para ${toPlayer.name}`;
    
    const pendingObj = {
        type: 'player_transfer',
        amount: amount,
        fromPlayer: currentPlayer.id,
        fromName: currentPlayer.name,
        toPlayer: toPlayerId,
        toName: toPlayer.name,
        description: description,
        timestamp: Date.now(),
        isToBanker: isToBanker // NOVO: flag para identificar se é para o banqueiro
    };
    
    pendingRef.set(pendingObj)
        .then(() => {
            const message = isToBanker 
                ? `Pagamento de R$ ${amount} enviado para ${toPlayer.name}!`
                : `Transferência de R$ ${amount} enviada para ${toPlayer.name}!`;
            showSuccess(message);
            resetTransferForm();
        })
        .catch(err => {
            console.error('Erro criando pending transfer:', err);
            showError('Erro ao enviar transferência.');
        });
}

// NOVO: Resetar formulário de transferência
function resetTransferForm() {
    transferAmount = 0;
    selectedDestination = null;
    
    // Remover seleção visual
    document.querySelectorAll('.player-mini-card').forEach(card => {
        card.classList.remove('selected');
    });
    
    updateTransferDisplay();
    updateTransferButtonState();
}

// CORREÇÃO: Função para remover event listeners (ATUALIZADA)
function removeEventListeners() {
    console.log('🧹 Removendo event listeners antigos...');
    
    const elementsToReset = ['addPlayerForm', 'bankToPlayerForm', 'chargePlayerForm', 'resetGameBtn'];
    
    elementsToReset.forEach(elementId => {
        const element = document.getElementById(elementId);
        if (element) {
            console.log(`🔄 Resetando elemento: ${elementId}`);
            const newElement = element.cloneNode(true);
            element.parentNode.replaceChild(newElement, element);
        }
    });
}

// CORREÇÃO: Função separada para o reset do jogo
function handleResetGame() {
    if (!confirm('Tem certeza que deseja resetar o jogo? Todos os jogadores voltarão para R$ 1500.')) return;
    resetGame();
}

// --------------------- Sistema de Tabs Corrigido ---------------------
// --------------------- Sistema de Tabs Corrigido ---------------------
function initTabs() {
    console.log('🔧 Inicializando sistema de tabs...');
    
    const tabs = document.querySelectorAll('.tab');
    const contents = document.querySelectorAll('.tab-content');

    console.log(`📑 Encontradas ${tabs.length} tabs e ${contents.length} conteúdos`);

    // Primeiro, ocultar todos os conteúdos exceto o ativo
    contents.forEach(content => {
        if (!content.classList.contains('active')) {
            content.style.display = 'none';
        } else {
            content.style.display = 'block';
        }
    });

    // CORREÇÃO: Garantir que a aba do banqueiro esteja oculta inicialmente se o usuário não for banqueiro
    updateBankerTabVisibility();

    // Configurar event listeners para todas as tabs
    tabs.forEach(tab => {
        tab.addEventListener('click', (e) => {
            e.preventDefault();
            const targetTab = tab.getAttribute('data-tab');
            console.log(`🔄 Clicou na tab: ${targetTab}`);

            // CORREÇÃO: Verificar se é a aba do banqueiro e se o usuário tem permissão
            if (targetTab === 'banker') {
                const isUserBanker = bankerId && players[bankerId] && players[bankerId].userId === currentUser?.uid;
                if (!isUserBanker) {
                    console.log('❌ Usuário não é banqueiro, ignorando clique na aba banqueiro');
                    showError('Apenas o banqueiro pode acessar esta aba.');
                    return;
                }
            }

            // CORREÇÃO: Remover active de todas as tabs
            tabs.forEach(t => {
                t.classList.remove('active');
            });
            
            // CORREÇÃO: Ocultar todos os conteúdos
            contents.forEach(c => {
                c.classList.remove('active');
                c.style.display = 'none';
            });

            // Ativar tab clicada
            tab.classList.add('active');
            
            // Ativar e mostrar conteúdo correspondente
            const targetContent = document.querySelector(`.tab-content[data-tab="${targetTab}"]`);
            if (targetContent) {
                targetContent.classList.add('active');
                targetContent.style.display = 'block';
                console.log(`✅ Ativando conteúdo: ${targetTab}`);
            } else {
                console.error(`❌ Conteúdo não encontrado para tab: ${targetTab}`);
            }
            
            // CORREÇÃO: Atualizar visibilidade da aba do banqueiro após mudar de tab
            updateBankerTabVisibility();
        });
    });

    // CORREÇÃO: Garantir que apenas a primeira tab esteja ativa inicialmente
    const activeTabs = document.querySelectorAll('.tab.active');
    if (activeTabs.length > 1) {
        // Se há mais de uma tab ativa, manter apenas a primeira
        for (let i = 1; i < activeTabs.length; i++) {
            activeTabs[i].classList.remove('active');
        }
    }
}

// NOVA FUNÇÃO: Controlar visibilidade da aba do banqueiro
function updateBankerTabVisibility() {
    const isUserBanker = bankerId && players[bankerId] && players[bankerId].userId === currentUser?.uid;
    
    console.log('👑 Atualizando visibilidade da aba banqueiro:', {
        isUserBanker: isUserBanker,
        bankerId: bankerId,
        currentUser: currentUser ? currentUser.uid : 'Nenhum'
    });
    
    if (bankerTab) {
        if (isUserBanker) {
            // Usuário é banqueiro - mostrar aba
            bankerTab.style.display = 'inline-block';
            bankerTab.removeAttribute('style');
        } else {
            // Usuário não é banqueiro - ocultar completamente a aba
            bankerTab.style.display = 'none';
            
            // Se a aba banqueiro estava ativa, mudar para dashboard
            if (bankerTab.classList.contains('active')) {
                bankerTab.classList.remove('active');
                if (bankerContent) {
                    bankerContent.style.display = 'none';
                    bankerContent.classList.remove('active');
                }
                
                // Ativar dashboard
                const dashboardTab = document.querySelector('.tab[data-tab="dashboard"]');
                const dashboardContent = document.querySelector('.tab-content[data-tab="dashboard"]');
                if (dashboardTab && dashboardContent) {
                    dashboardTab.classList.add('active');
                    dashboardContent.style.display = 'block';
                    dashboardContent.classList.add('active');
                }
            }
        }
    }
}

// --------------------- Carregar dados do jogo (ATUALIZADA) ---------------------
function loadGameData() {
    console.log('🔍 Iniciando loadGameData()');

    // Carregar jogadores
    database.ref('players').on('value', snapshot => {
        console.log('📊 Snapshot de players recebido');
        
        players = snapshot.val() || {};
        console.log('👥 Jogadores carregados:', players);
        console.log('📈 Número de jogadores:', Object.keys(players).length);
        
        // Atualizar UI
        updatePlayersUI();
        updatePlayerSelects();
        findCurrentPlayer();
        
        // CORREÇÃO: Atualizar sistema do banqueiro sempre que os jogadores mudam
        updateBankerSystem();
        
    }, error => {
        console.error('❌ Erro ao carregar players:', error);
    });

    // Carregar transações
    database.ref('transactions').limitToLast(50).on('value', snapshot => {
        transactions = [];
        snapshot.forEach(childSnapshot => {
            const t = childSnapshot.val();
            transactions.unshift(t);
        });
        updateTransactionHistory();
    });

    // Carregar banqueiro com listener
    database.ref('banker').on('value', snapshot => {
        bankerId = snapshot.val();
        console.log('🏦 Banqueiro atual:', bankerId);
        console.log('👤 Usuário atual:', currentUser ? currentUser.uid : 'Nenhum');
        
        // Atualizar UI dos jogadores para mostrar/ocultar botões
        updatePlayersUI();
        
        // CORREÇÃO: Atualizar sistema do banqueiro quando o banqueiro muda
        updateBankerSystem();
        
        // Verificar se o usuário atual é o banqueiro
        checkIfUserIsBanker();
    });

    // Listener para pendings (notificações)
    database.ref('pending').on('value', snapshot => {
        const pendingAll = snapshot.val() || {};
        displayRelevantPendings(pendingAll);
    });
}

// --------------------- PENDINGS (notificações em tempo real) ---------------------
function displayRelevantPendings(pendingAll) {
    // Limpar UI
    if (!notificationsList) return;
    notificationsList.innerHTML = '';

    // pendingAll tem formato: { targetPlayerId: { pendingId: {...} } }
    for (const targetId in pendingAll) {
        // Se o target é o currentPlayer.id (se o player estiver vinculado) OU se targetId === bankerId (banqueiro)
        if (!currentPlayer && !currentUser) continue; // sem usuário ainda
        // Mostramos pendings destinados ao jogador logado (quando ele tiver personagem) e ao banqueiro (banqueiro vê pedidos ao banco)
        const showForThisClient = (currentPlayer && targetId === currentPlayer.id) || (bankerId && targetId === bankerId && players[targetId] && players[targetId].userId === currentUser.uid);

        if (!showForThisClient) continue;

        const mapPending = pendingAll[targetId] || {};
        for (const pendingId in mapPending) {
            const p = mapPending[pendingId];
            const card = createPendingCard(targetId, pendingId, p);
            notificationsList.appendChild(card);
        }
    }

    // Caso banca veja pendings, também preencher um painel do banqueiro, se existir
    if (bankerContent) {
        const bankerPanel = document.getElementById('bankerNotifications');
        if (bankerPanel) {
            bankerPanel.innerHTML = '';
            // mostrar pendings destinados ao banqueiroId (se existir)
            if (bankerId && pendingAll[bankerId]) {
                for (const pid in pendingAll[bankerId]) {
                    const p = pendingAll[bankerId][pid];
                    const card = createPendingCard(bankerId, pid, p, true);
                    bankerPanel.appendChild(card);
                }
            }
        }
    }
}

function createPendingCard(targetId, pendingId, p, forBankerPanel = false) {
    // p: { type, amount, fromPlayer, fromName, toPlayer, description, timestamp }
    const wrapper = document.createElement('div');
    wrapper.className = 'pending-card';
    wrapper.style.border = '1px solid #ddd';
    wrapper.style.padding = '10px';
    wrapper.style.borderRadius = '8px';
    wrapper.style.display = 'flex';
    wrapper.style.justifyContent = 'space-between';
    wrapper.style.alignItems = 'center';
    wrapper.style.gap = '10px';

    const info = document.createElement('div');
    const ts = new Date(p.timestamp).toLocaleString();
    info.innerHTML = `<strong>${p.description || p.type}</strong><br><small>${p.fromName || p.fromPlayer || ''} → ${p.toName || p.toPlayer || ''} • ${ts}</small>`;

    const actions = document.createElement('div');

    const acceptBtn = document.createElement('button');
    acceptBtn.className = 'btn btn-success';
    acceptBtn.textContent = (p.type === 'bank_charge' || p.type === 'player_charge') ? 'Pagar' : 'Receber';
    acceptBtn.style.marginRight = '6px';

    const rejectBtn = document.createElement('button');
    rejectBtn.className = 'btn btn-danger';
    rejectBtn.textContent = 'Recusar';

    // cor do card: verde para receber, vermelho para cobrança a pagar (quando o current player deve pagar)
    if ((currentPlayer && targetId === currentPlayer.id && (p.type === 'bank_transfer' || p.type === 'player_transfer')) ||
        (bankerId && targetId === bankerId && forBankerPanel)) {
        wrapper.style.background = '#e8f8ef'; // verde suave
    } else if (currentPlayer && targetId === currentPlayer.id && (p.type === 'bank_charge' || p.type === 'player_charge')) {
        wrapper.style.background = '#fdecea'; // vermelho suave
    } else {
        wrapper.style.background = '#f5f7fa';
    }

    // Quando aceitar: aplicar a transação (somar/subtrair conforme tipo)
    acceptBtn.addEventListener('click', () => {
        acceptPending(targetId, pendingId, p);
    });

    rejectBtn.addEventListener('click', () => {
        rejectPending(targetId, pendingId, p);
    });

    actions.appendChild(acceptBtn);
    actions.appendChild(rejectBtn);

    wrapper.appendChild(info);
    wrapper.appendChild(actions);

    return wrapper;
}

function acceptPending(targetId, pendingId, p) {
    const pendingRef = database.ref(`pending/${targetId}/${pendingId}`);

    pendingRef.once('value').then(snap => {
        if (!snap.exists()) {
            showError('Ops — notificação já foi processada ou removida.');
            playErrorSound();
            return;
        }
        const data = snap.val();

        // Decidir lógica por tipo (REMOVER SONS DAQUI - eles serão tocados nas funções apply)
        switch (data.type) {
            case 'player_transfer':
                // remetente -> destinatário (recipient recebe)
                applyPlayerTransfer(data.fromPlayer, data.toPlayer, data.amount, data.description);
                // REMOVIDO: playCoinSound() daqui - será tocado em applyPlayerTransfer
                break;

            case 'bank_transfer':
                // banco -> jogador
                applyBankTransfer(data.toPlayer, data.amount, data.description);
                // REMOVIDO: playCoinSound() daqui - será tocado em applyBankTransfer
                break;

            case 'bank_charge':
                // player -> bank (cobrança do banco)
                applyCharge(data.fromPlayer, data.toPlayer, data.amount, data.description);
                // REMOVIDO: playCashRegisterSound() daqui - será tocado em applyCharge
                break;

            case 'bank_payment': // NOVO: pagamento voluntário ao banco
                applyBankPayment(data.fromPlayer, data.amount, data.description);
                // REMOVIDO: playCashRegisterSound() daqui - será tocado em applyBankPayment
                break;

            default:
                console.warn('Tipo de pending desconhecido:', data.type);
                break;
        }

        // remover pending
        pendingRef.remove().then(() => {
            showSuccess('Notificação aceita e processada.');
        }).catch(err => {
            console.error('Erro removendo pending:', err);
        });
    }).catch(err => {
        console.error('Erro lendo pending:', err);
        playErrorSound();
    });
}

// NOVA FUNÇÃO: Aplicar pagamento ao banco (CORRIGIDA)
function applyBankPayment(fromPlayerId, amount, description = '') {
    database.ref(`players/${fromPlayerId}`).once('value')
        .then(snap => {
            if (!snap.exists()) { 
                showError('Jogador não encontrado para pagamento.'); 
                return; 
            }
            const p = snap.val();
            if ((p.balance || 0) < amount) {
                showError('Saldo insuficiente para completar o pagamento.');
                return;
            }
            const newBal = p.balance - amount;
            
            const finalDescription = description || `Banco recebeu R$ ${amount} de ${p.name}`;
            
            return Promise.all([
                database.ref(`players/${fromPlayerId}/balance`).set(newBal),
                database.ref('transactions').push({
                    type: 'bank_payment',
                    fromPlayer: fromPlayerId,
                    amount: amount,
                    timestamp: Date.now(),
                    description: finalDescription
                })
            ]);
        })
        .then(() => {
            // CORREÇÃO: Som APENAS para quem PAGA ao banco
            console.log('💰 Pagamento ao banco - som tocando para quem paga:', fromPlayerId);
            playCashRegisterSound(); // Som de caixa registradora para quem PAGA ao banco
            showSuccess('Pagamento ao banco aplicado com sucesso.');
        })
        .catch(err => { 
            console.error('Erro applyBankPayment:', err); 
            playErrorSound();
            showError('Erro ao aplicar pagamento ao banco.'); 
        });
}

function rejectPending(targetId, pendingId, p) {
    const pendingRef = database.ref(`pending/${targetId}/${pendingId}`);
    pendingRef.remove()
        .then(() => {
            showSuccess('Notificação recusada.');
        })
        .catch(err => {
            console.error('Erro recusando pending:', err);
            showError('Erro ao recusar notificação.');
        });
}

// --------------------- Funções que aplicam transações reais (quando aceitas) ---------------------
function applyPlayerTransfer(fromPlayerId, toPlayerId, amount, description = '') {
    console.log('🔊 DEBUG: applyPlayerTransfer chamado - SOM DEVERIA TOCAR AQUI');
    const fromRef = database.ref(`players/${fromPlayerId}/balance`);
    const toRef = database.ref(`players/${toPlayerId}/balance`);

    Promise.all([database.ref(`players/${fromPlayerId}`).once('value'), database.ref(`players/${toPlayerId}`).once('value')])
        .then(([fromSnap, toSnap]) => {
            if (!fromSnap.exists() || !toSnap.exists()) {
                showError('Jogador não encontrado para transferência.');
                return;
            }
            const fromData = fromSnap.val();
            const toData = toSnap.val();

            if (fromData.balance < amount) {
                showError('Saldo insuficiente para completar a transferência.');
                return;
            }

            const newFrom = fromData.balance - amount;
            const newTo = toData.balance + amount;

            return Promise.all([
                fromRef.set(newFrom),
                toRef.set(newTo),
                database.ref('transactions').push({
                    type: 'player_transfer',
                    fromPlayer: fromPlayerId,
                    toPlayer: toPlayerId,
                    amount: amount,
                    timestamp: Date.now(),
                    description: description || `Transferência de ${fromData.name} para ${toData.name}`
                })
            ]);
        })
        .then(() => {
            // CORREÇÃO: Som APENAS para quem RECEBE (destinatário)
            console.log('💰 Transferência aplicada - tocando som para destinatário:', toPlayerId);
            playCoinSound(); // Som de moedas para quem RECEBE
            showSuccess('Transferência aplicada com sucesso.');
        })
        .catch(err => {
            console.error('Erro aplicando player transfer:', err);
            playErrorSound();
            showError('Erro ao aplicar transferência.');
        });
}

function applyBankTransfer(toPlayerId, amount, description = '') {
    const toRef = database.ref(`players/${toPlayerId}/balance`);
    database.ref(`players/${toPlayerId}`).once('value')
        .then(snap => {
            if (!snap.exists()) { showError('Jogador não encontrado.'); return; }
            const p = snap.val();
            const newBal = (p.balance || 0) + amount;
            return Promise.all([
                toRef.set(newBal),
                database.ref('transactions').push({
                    type: 'bank_transfer',
                    toPlayer: toPlayerId,
                    amount: amount,
                    timestamp: Date.now(),
                    description: description || `Transferência do banco para ${p.name}`
                })
            ]);
        })
        .then(() => {
            // CORREÇÃO: Som APENAS para quem RECEBE do banco
            console.log('💰 Transferência do banco - som tocando para destinatário:', toPlayerId);
            playCoinSound(); // Som de moedas para quem RECEBE do banco
            showSuccess('Transferência do banco aplicada.');
        })
        .catch(err => { 
            console.error('Erro applyBankTransfer:', err); 
            playErrorSound();
            showError('Erro ao aplicar transferência do banco.'); 
        });
}

function applyCharge(fromPlayerId, toPlayerId, amount, description = '') {
    database.ref(`players/${fromPlayerId}`).once('value')
        .then(snap => {
            if (!snap.exists()) { showError('Jogador não encontrado para cobrança.'); return; }
            const p = snap.val();
            if ((p.balance || 0) < amount) {
                showError('Saldo insuficiente para pagar a cobrança.');
                return;
            }
            const newBal = p.balance - amount;
            return Promise.all([
                database.ref(`players/${fromPlayerId}/balance`).set(newBal),
                database.ref('transactions').push({
                    type: 'bank_charge',
                    fromPlayer: fromPlayerId,
                    toPlayer: toPlayerId,
                    amount: amount,
                    timestamp: Date.now(),
                    description: description || `Cobrança de ${p.name}`
                })
            ]);
        })
        .then(() => {
            // CORREÇÃO: Som APENAS para quem PAGA ao banco
            // toPlayerId é o banqueiro, fromPlayerId é quem paga
            console.log('💰 Cobrança aplicada - som tocando para quem paga:', fromPlayerId);
            playCashRegisterSound(); // Som de caixa registradora para quem PAGA
            showSuccess('Cobrança aplicada com sucesso.');
        })
        .catch(err => { 
            console.error('Erro applyCharge:', err); 
            playErrorSound();
            showError('Erro ao aplicar cobrança.'); 
        });
}

// --------------------- FUNÇÕES QUE GERAM PENDINGS (chamadas pelos forms) ---------------------
function requestTransferToPlayer(e) {
    e.preventDefault();
    if (!currentPlayer) {
        showError('Você precisa ter um personagem vinculado para transferir.');
        return;
    }
    const toPlayerId = document.getElementById('transferToPlayer').value;
    const amount = parseInt(document.getElementById('transferAmount').value);
    if (!toPlayerId || !amount || amount <= 0) { showError('Preencha corretamente.'); return; }

    // criar pending no nó do jogador destino
    const pendingRef = database.ref(`pending/${toPlayerId}`).push();
    const pendingId = pendingRef.key;
    const pendingObj = {
        type: 'player_transfer',
        amount,
        fromPlayer: currentPlayer.id,
        fromName: currentPlayer.name,
        toPlayer: toPlayerId,
        toName: players[toPlayerId] ? players[toPlayerId].name : '',
        description: `${currentPlayer.name} enviou R$ ${amount} para ${players[toPlayerId].name}`,
        timestamp: Date.now()
    };
    pendingRef.set(pendingObj)
        .then(() => {
            showSuccess('Notificação enviada. O jogador precisa aceitar para receber.');
            document.getElementById('transferAmount').value = '';
        })
        .catch(err => {
            console.error('Erro criando pending transfer:', err);
            showError('Erro ao enviar notificação.');
        });
}

function requestBankTransfer(e) {
    e.preventDefault();
    if (!bankerId || !players[bankerId] || players[bankerId].userId !== currentUser.uid) {
        showError('Apenas o banqueiro pode enviar do banco.');
        return;
    }
    const toPlayerId = document.getElementById('bankToPlayer').value;
    const amount = parseInt(document.getElementById('bankToPlayerAmount').value);
    if (!toPlayerId || !amount || amount <= 0) { showError('Preencha corretamente.'); return; }

    // cria pending no player destino
    const pendingRef = database.ref(`pending/${toPlayerId}`).push();
    const pendingObj = {
        type: 'bank_transfer',
        amount,
        fromPlayer: bankerId,
        fromName: players[bankerId] ? players[bankerId].name : 'Banco',
        toPlayer: toPlayerId,
        toName: players[toPlayerId] ? players[toPlayerId].name : '',
        description: `Banco enviou R$ ${amount} para ${players[toPlayerId].name}`,
        timestamp: Date.now()
    };
    pendingRef.set(pendingObj)
        .then(() => {
            showSuccess('Transferência do banco enviada como notificação.');
            document.getElementById('bankToPlayerAmount').value = '';
        })
        .catch(err => {
            console.error('Erro criando pending bank transfer:', err);
            showError('Erro ao enviar notificação do banco.');
        });
}

function requestChargePlayer(e) {
    e.preventDefault();
    if (!bankerId || !players[bankerId] || players[bankerId].userId !== currentUser.uid) {
        showError('Apenas o banqueiro pode cobrar jogadores.');
        return;
    }
    const fromPlayerId = document.getElementById('chargePlayer').value;
    const amount = parseInt(document.getElementById('chargeAmount').value);
    if (!fromPlayerId || !amount || amount <= 0) { showError('Preencha corretamente.'); return; }

    // cria pending no player a ser cobrado
    const pendingRef = database.ref(`pending/${fromPlayerId}`).push();
    const pendingObj = {
        type: 'bank_charge',
        amount,
        fromPlayer: fromPlayerId,
        fromName: players[fromPlayerId] ? players[fromPlayerId].name : '',
        toPlayer: bankerId,
        toName: players[bankerId] ? players[bankerId].name : 'Banco',
        description: `Banco solicitou R$ ${amount} de ${players[fromPlayerId].name}`,
        timestamp: Date.now()
    };
    pendingRef.set(pendingObj)
        .then(() => {
            showSuccess('Cobrança enviada como notificação. O jogador precisa pagar/salvar.');
            document.getElementById('chargeAmount').value = '';
        })
        .catch(err => {
            console.error('Erro criando pending charge:', err);
            showError('Erro ao enviar cobrança.');
        });
}

// --------------------- Atualizar selects e UI de players (preservadas e estendidas) ---------------------
function updatePlayerSelects() {
    console.log('🔄 Atualizando selects de jogadores...');
    
    // Atualizar selects antigos (para outras funcionalidades)
    const selects = [
        { id: 'bankToPlayer', excludeCurrent: false },
        { id: 'chargePlayer', excludeCurrent: false }
    ];
    
    selects.forEach(selectConfig => {
        const select = document.getElementById(selectConfig.id);
        if (!select) return;
        
        const currentValue = select.value;
        while (select.options.length > 1) select.remove(1);

        for (const playerId in players) {
            const player = players[playerId];
            if (selectConfig.excludeCurrent && currentPlayer && playerId === currentPlayer.id) continue;
            const option = document.createElement('option');
            option.value = playerId;
            option.textContent = player.name + (player.userId && player.userId !== currentUser.uid ? ' (Ocupado)' : '');
            select.appendChild(option);
        }
        
        if (currentValue && select.querySelector(`option[value="${currentValue}"]`)) {
            select.value = currentValue;
        }
    });

    // Atualizar destinos de transferência visual
    updateTransferDestinations();
    
    // NOVO: Atualizar sistema do banqueiro (com verificação)
    if (bankerId && players[bankerId] && players[bankerId].userId === currentUser?.uid) {
        updateBankerSystem();
    }
    
    updateBankTransferCalculator();
    updateChargeCalculator();
}

function updatePlayersUI() {
    console.log('🎨 Atualizando UI dos jogadores. Total:', Object.keys(players).length);
    console.log('🏦 Banqueiro atual:', bankerId);
    
    playersList.innerHTML = '';
    
    if (Object.keys(players).length === 0) {
        playersList.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 40px; background: #f8f9fa; border-radius: 10px;">
                <h3>Nenhum jogador cadastrado</h3>
                <p>Adicione o primeiro jogador usando o formulário acima.</p>
            </div>
        `;
        console.log('📭 Nenhum jogador para exibir');
        return;
    }
    
    for (const playerId in players) {
        const player = players[playerId];
        const isBanker = bankerId === playerId;
        const isCurrentUser = currentPlayer && player.userId === currentUser.uid;
        
        const playerCard = document.createElement('div');
        playerCard.className = `player-card ${isBanker ? 'banker' : ''} ${isCurrentUser ? 'current-user' : ''}`;
        
        playerCard.innerHTML = `
            <div class="player-card-content">
                ${isBanker ? '<div class="banker-indicator">BANQUEIRO</div>' : ''}
                <div class="player-card-header">
                    <div class="player-avatar">${player.name.charAt(0).toUpperCase()}</div>
                    <div class="player-info">
                        ${isBanker ? '<div class="banker-badge-inside">Banqueiro</div>' : ''}
                        <div class="player-name">${player.name}</div>
                        <div class="player-balance">R$ ${player.balance}</div>
                        <div class="player-status">
                            ${isCurrentUser ? '<div class="user-indicator you"><i class="fas fa-user"></i> Você</div>' : ''}
                            ${player.userId && !isCurrentUser ? '<div class="user-indicator occupied"><i class="fas fa-user"></i> Ocupado</div>' : ''}
                        </div>
                    </div>
                </div>
                <div class="player-card-controls">
                    <!-- Botões serão adicionados via JavaScript -->
                </div>
            </div>
        `;

        const controls = playerCard.querySelector('.player-card-controls');
        
        const userIsBanker = bankerId && players[bankerId] && players[bankerId].userId === currentUser?.uid;
        const noBankerDefined = !bankerId;

        // Botão Editar - sempre visível para o próprio usuário ou se não há banqueiro
        if (noBankerDefined || isCurrentUser || (userIsBanker && !isBanker)) {
            const editBtn = document.createElement('button');
            editBtn.className = 'btn btn-edit';
            editBtn.innerHTML = '<i class="fas fa-edit"></i> Editar';
            editBtn.addEventListener('click', () => {
                const newName = prompt('Novo nome do jogador:', player.name);
                if (newName && newName.trim()) {
                    editPlayerName(playerId, newName.trim());
                }
            });
            controls.appendChild(editBtn);
        }
        
        // Botão Excluir - sempre visível para o próprio usuário ou se não há banqueiro
        if (noBankerDefined || isCurrentUser || (userIsBanker && !isBanker)) {
            const delBtn = document.createElement('button');
            delBtn.className = 'btn btn-delete';
            delBtn.innerHTML = '<i class="fas fa-trash"></i> Excluir';
            delBtn.addEventListener('click', () => {
                if (confirm(`Excluir jogador ${player.name}? Esta ação não poderá ser desfeita.`)) {
                    deletePlayer(playerId);
                }
            });
            controls.appendChild(delBtn);
        }

        // Botão Tornar Banqueiro - visível quando:
        // 1. Não há banqueiro definido OU
        // 2. O usuário atual é o banqueiro E este jogador não é o banqueiro atual
        const canMakeBanker = noBankerDefined || (userIsBanker && !isBanker);
        
        if (canMakeBanker && !isBanker) {
            const makeBankerBtn = document.createElement('button');
            makeBankerBtn.className = 'btn btn-make-banker';
            makeBankerBtn.innerHTML = '<i class="fas fa-crown"></i> Tornar Banqueiro';
            makeBankerBtn.addEventListener('click', () => {
                if (confirm(`Tornar ${player.name} o banqueiro?\n\nO banqueiro tem acesso às funções do banco e pode cobrar outros jogadores.`)) {
                    makeBanker(playerId);
                }
            });
            controls.appendChild(makeBankerBtn);
        }

        // Mensagem quando não há ações disponíveis
        if (controls.children.length === 0) {
            if (isBanker && !isCurrentUser) {
                controls.innerHTML = '<div class="no-actions-message">Apenas o banqueiro pode gerenciar este jogador</div>';
            } else if (isBanker && isCurrentUser) {
                controls.innerHTML = '<div class="no-actions-message">Você é o banqueiro</div>';
            }
        }

        playersList.appendChild(playerCard);
    }
    console.log('✅ UI dos jogadores atualizada');
    
    // CORREÇÃO: Atualizar visibilidade da aba do banqueiro após atualizar os jogadores
    updateBankerTabVisibility();
}

// --------------------- Encontrar o personagem do usuário atual (preservado) ---------------------
function findCurrentPlayer() {
    currentPlayer = null;
    for (const playerId in players) {
        if (players[playerId].userId === currentUser.uid) {
            currentPlayer = players[playerId];
            currentPlayer.id = playerId;
            console.log('🎯 Personagem encontrado:', currentPlayer.name);
            updatePlayerUI();
            break;
        }
    }
    if (!currentPlayer) {
        console.log('❌ Nenhum personagem vinculado ao usuário');
        // Não criar automaticamente para não alterar comportamento existente
    }
}

// --------------------- Atualizar player UI (preservado) ---------------------
function updatePlayerUI() {
    if (currentPlayer) {
        playerBalance.textContent = `R$ ${currentPlayer.balance}`;
        const cb = document.getElementById('currentBalance');
        if (cb) cb.textContent = currentPlayer.balance;
        console.log('💰 Saldo atualizado:', currentPlayer.balance);
    } else {
        // limpar saldo exibido
        playerBalance.textContent = `R$ 0`;
        const cb = document.getElementById('currentBalance');
        if (cb) cb.textContent = '0';
    }
}

// --------------------- Editar e deletar jogador ---------------------
function editPlayerName(playerId, newName) {
    database.ref(`players/${playerId}/name`).set(newName)
        .then(() => {
            showSuccess('Nome do jogador atualizado.');
        })
        .catch(err => {
            console.error('Erro editPlayerName:', err);
            showError('Erro ao editar nome do jogador.');
        });
}

function deletePlayer(playerId) {
    // remover player, pendings relacionados e transações (opcional: só removing player here)
    database.ref(`players/${playerId}`).remove()
        .then(() => {
            // remover pendings para esse player (se houver)
            database.ref(`pending/${playerId}`).remove().catch(()=>{});
            showSuccess('Jogador excluído.');
        })
        .catch(err => {
            console.error('Erro deletePlayer:', err);
            showError('Erro ao excluir jogador.');
        });
}

// --------------------- Tornar banqueiro (preservado) ---------------------
function makeBanker(playerId) {
    console.log('👑 Tentando tornar banqueiro o jogador:', playerId);
    
    if (!playerId) {
        showError('ID do jogador inválido');
        return;
    }

    if (!players[playerId]) {
        showError('Jogador não encontrado');
        return;
    }

    showLoading('Definindo banqueiro...');
    
    database.ref('banker').set(playerId)
        .then(() => {
            hideLoading();
            showSuccess(`🎉 ${players[playerId].name} agora é o banqueiro!`);
            console.log('✅ Banqueiro definido com sucesso:', playerId);
            
            // Atualizar a UI imediatamente
            updatePlayersUI();
            checkIfUserIsBanker();
        })
        .catch(error => {
            hideLoading();
            console.error('❌ Erro ao alterar banqueiro:', error);
            showError('Erro ao alterar banqueiro: ' + error.message);
        });
}

// --------------------- Verificar se usuário é banqueiro (SIMPLIFICADA) ---------------------
function checkIfUserIsBanker() {
    console.log('🔍 Verificando se usuário é banqueiro...', {
        bankerId: bankerId,
        currentUser: currentUser ? currentUser.uid : 'Nenhum',
        bankerPlayer: bankerId ? players[bankerId] : 'Nenhum'
    });

    // Limpar badge anterior do header
    document.querySelector('.banker-badge')?.remove();

    const isUserBanker = bankerId && players[bankerId] && players[bankerId].userId === currentUser?.uid;
    
    if (isUserBanker) {
        console.log('✅ Usuário atual É o banqueiro');
        
        // Mostrar badge no header
        const userInfoDiv = document.querySelector('.user-info');
        if (userInfoDiv && !userInfoDiv.querySelector('.banker-badge')) {
            const badge = document.createElement('div');
            badge.className = 'banker-badge';
            badge.textContent = 'Banqueiro';
            badge.style.marginLeft = '10px';
            userInfoDiv.appendChild(badge);
        }
        
        // CORREÇÃO: Garantir que o sistema do banqueiro está atualizado
        updateBankerSystem();
    } else {
        console.log('❌ Usuário atual NÃO é o banqueiro');
    }
    
    // Usar a função dedicada para controlar a visibilidade da aba
    updateBankerTabVisibility();
    
    // Sempre atualizar os selects dos formulários
    updatePlayerSelects();
}

// --------------------- Calculadoras (preservadas) ---------------------
function updateTransferCalculator() {
    const amount = parseInt(document.getElementById('transferAmount')?.value) || 0;
    const currentBalance = currentPlayer ? currentPlayer.balance : 0;
    document.getElementById('transferValue') && (document.getElementById('transferValue').textContent = amount);
    document.getElementById('newBalance') && (document.getElementById('newBalance').textContent = Math.max(0, currentBalance - amount));
}

function updateBankTransferCalculator() {
    const amount = parseInt(document.getElementById('bankToPlayerAmount')?.value) || 0;
    document.getElementById('bankToPlayerValue') && (document.getElementById('bankToPlayerValue').textContent = amount);
}

function updateChargeCalculator() {
    const amount = parseInt(document.getElementById('chargeAmount')?.value) || 0;
    const playerId = document.getElementById('chargePlayer')?.value;
    const playerBalance = playerId ? players[playerId].balance : 0;
    document.getElementById('chargeValue') && (document.getElementById('chargeValue').textContent = amount);
    document.getElementById('playerBalanceBeforeCharge') && (document.getElementById('playerBalanceBeforeCharge').textContent = playerBalance);
    document.getElementById('playerBalanceAfterCharge') && (document.getElementById('playerBalanceAfterCharge').textContent = Math.max(0, playerBalance - amount));
}

// --------------------- Histórico de transações (preservado) ---------------------
function updateTransactionHistory() {
    transactionHistory.innerHTML = '';
    if (transactions.length === 0) {
        transactionHistory.innerHTML = '<p style="text-align: center; padding: 20px;">Nenhuma transação realizada ainda.</p>';
        return;
    }
    transactions.forEach(transaction => {
        const transactionItem = document.createElement('div');
        transactionItem.className = 'transaction-item';
        let amountClass = 'transaction-amount';
        let amountPrefix = '';
        if (transaction.type === 'bank_transfer' || 
            (transaction.type === 'player_transfer' && transaction.toPlayer === currentPlayer?.id)) {
            amountClass += ' positive';
            amountPrefix = '+';
        } else {
            amountClass += ' negative';
            amountPrefix = '-';
        }
        transactionItem.innerHTML = `
            <div class="transaction-details">
                <div>${transaction.description}</div>
                <small>${new Date(transaction.timestamp).toLocaleString()}</small>
            </div>
            <div class="${amountClass}">${amountPrefix}R$ ${transaction.amount}</div>
        `;
        transactionHistory.appendChild(transactionItem);
    });
}

// --------------------- Undo (preservado) ---------------------
function undoTransaction(transaction) {
    if (!confirm('Tem certeza que deseja desfazer esta transação?')) return;
    switch (transaction.type) {
        case 'player_transfer':
            if (players[transaction.fromPlayer] && players[transaction.toPlayer]) {
                const fromNewBalance = players[transaction.fromPlayer].balance + transaction.amount;
                const toNewBalance = players[transaction.toPlayer].balance - transaction.amount;
                database.ref('players/' + transaction.fromPlayer + '/balance').set(fromNewBalance);
                database.ref('players/' + transaction.toPlayer + '/balance').set(toNewBalance);
            }
            break;
        case 'bank_transfer':
            if (players[transaction.toPlayer]) {
                const newBalance = players[transaction.toPlayer].balance - transaction.amount;
                database.ref('players/' + transaction.toPlayer + '/balance').set(newBalance);
            }
            break;
        case 'bank_charge':
            if (players[transaction.fromPlayer]) {
                const newBalance = players[transaction.fromPlayer].balance + transaction.amount;
                database.ref('players/' + transaction.fromPlayer + '/balance').set(newBalance);
            }
            break;
    }
    showSuccess('Transação desfeita com sucesso!');
}

// --------------------- Resetar jogo ---------------------
function resetGame() {
    // setar todos players para 1500 e limpar transações e pendings
    const updates = {};
    for (const pid in players) {
        updates[`players/${pid}/balance`] = 1500;
    }
    updates['transactions'] = null; // remove histórico
    updates['pending'] = null; // limpa pendings
    database.ref().update(updates)
    database.ref('banker').remove()
        .then(() => {
            showSuccess('Jogo resetado: todos com R$1500, histórico e pendings removidos.');
        })
        .catch(err => {
            console.error('Erro resetGame:', err);
            showError('Erro ao resetar o jogo.');
        });
}

// --------------------- Testes e debug (preservados) ---------------------
function testFirebaseConnection() {
    console.log('🧪 TESTANDO CONEXÃO COM FIREBASE...');
    console.log('🔐 Usuário autenticado:', auth.currentUser ? auth.currentUser.email : 'Nenhum');
    const testRef = database.ref('test_connection');
    testRef.set({ timestamp: Date.now(), message: 'Teste de conexão', user: auth.currentUser ? auth.currentUser.email : 'anonymous' })
    .then(() => testRef.once('value'))
    .then(snapshot => { console.log('📦 Dados de teste:', snapshot.val()); testRef.remove(); })
    .catch(error => { console.error('❌ Erro na conexão Firebase:', error); });
    const playersRef = database.ref('players');
    playersRef.once('value')
        .then(snapshot => {
            console.log('✅ Acesso aos players permitido');
            console.log('👥 Players no banco:', snapshot.val());
        })
        .catch(error => {
            console.error('❌ Acesso aos players negado:', error);
        });
}

function testSelects() {
    console.log('🧪 TESTANDO SELECTS...');
    const selects = ['transferToPlayer', 'bankToPlayer', 'chargePlayer'];
    selects.forEach(selectId => {
        const select = document.getElementById(selectId);
        if (select) {
            console.log(`🔍 Select ${selectId}:`, { existe: true, options: select.options.length, valor: select.value });
        } else {
            console.error(`❌ Select ${selectId} não encontrado!`);
        }
    });
}

// --------------------- Inicialização quando autenticado (preservado) ---------------------
auth.onAuthStateChanged((user) => {
    if (user) {
        currentUser = user;
        console.log('👤 Usuário autenticado, iniciando jogo...');
        // initGame will call loadGameData when currentUser exists
        initGame();
        // testar selects após breve delay
        setTimeout(() => {
            testSelects();
            console.log('🎯 Estado final dos players:', players);
        }, 1000);
    } else {
        // user logged out
        currentUser = null;
        // limpar UI onde aplicável
        updatePlayersUI();
        updatePlayerSelects();
        updateTransactionHistory();
    }
});

// --------------------- Mensagens UI (fallback se não existir em auth.js) ---------------------
if (typeof window.showError !== 'function') {
    window.showError = function(message) {
        console.error('ERROR:', message);
        alert(message);
    };
}

if (typeof window.showSuccess !== 'function') {
    window.showSuccess = function(message) {
        console.log('SUCCESS:', message);
    };
}

if (typeof window.showLoading !== 'function') {
    window.showLoading = function(message) {
        const sp = document.getElementById('loadingSpinner');
        if (sp) {
            sp.style.display = 'flex';
            sp.querySelector('p').textContent = message || 'Carregando...';
        }
    };
}

if (typeof window.hideLoading !== 'function') {
    window.hideLoading = function() {
        const sp = document.getElementById('loadingSpinner');
        if (sp) sp.style.display = 'none';
    };
}

// --------------------- Debug das Tabs ---------------------
function debugTabs() {
    console.log('🐛 DEBUG DAS TABS:');
    const tabs = document.querySelectorAll('.tab');
    const contents = document.querySelectorAll('.tab-content');
    
    console.log(`📑 Tabs encontradas: ${tabs.length}`);
    tabs.forEach(tab => {
        console.log(`  - ${tab.textContent} (data-tab: ${tab.getAttribute('data-tab')}, active: ${tab.classList.contains('active')})`);
    });
    
    console.log(`📦 Conteúdos encontrados: ${contents.length}`);
    contents.forEach(content => {
        console.log(`  - ${content.getAttribute('data-tab')} (active: ${content.classList.contains('active')}, display: ${content.style.display})`);
    });
}

// garantir que seja chamado junto com initGame
document.addEventListener('DOMContentLoaded', () => {
    console.log('📄 DOM carregado, inicializando tabs...');
    initTabs();
    
    // Debug após um breve delay
    setTimeout(() => {
        debugTabs();
    }, 500);
});

console.log('✅ game.js pronto (com pendings/notificações, gerenciamento e reset).');

// NOVO: Variáveis globais para o sistema do banqueiro
let bankerAction = 'send'; // 'send' ou 'receive'
let bankerSelectedPlayer = null;
let bankerAmount = 0;

// NOVO: Inicializar sistema do banqueiro (CORRIGIDA)
function initBankerSystem() {
    console.log('🏦 Inicializando sistema do banqueiro...');
    
    // Verificar se o elemento existe
    const bankerContent = document.getElementById('bankerContent');
    if (!bankerContent) {
        console.log('❌ Conteúdo do banqueiro não encontrado');
        return;
    }
    
    // Configurar botões de ação
    document.querySelectorAll('.btn-action').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const action = e.target.getAttribute('data-action');
            setBankerAction(action);
        });
    });

    // Configurar botões de valor
    document.querySelectorAll('#bankerContent .btn-amount').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const amount = parseInt(e.target.getAttribute('data-amount'));
            updateBankerAmount(amount);
        });
    });

    // Configurar botão limpar
    const clearBtn = document.getElementById('bankerClearAmountBtn');
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            bankerAmount = 0;
            updateBankerDisplay();
        });
    }

    // Configurar botão de ação
    const actionBtn = document.getElementById('bankerActionBtn');
    if (actionBtn) {
        actionBtn.addEventListener('click', handleBankerAction);
    }
    
    // CORREÇÃO: Inicializar o sistema imediatamente se já houver dados
    if (bankerId && players[bankerId] && players[bankerId].userId === currentUser?.uid) {
        console.log('✅ Usuário já é banqueiro, inicializando sistema...');
        updateBankerSystem();
    }
}

// NOVO: Definir ação do banqueiro
function setBankerAction(action) {
    bankerAction = action;
    
    // Atualizar UI dos botões
    document.querySelectorAll('.btn-action').forEach(btn => {
        btn.classList.remove('active');
    });
    document.querySelector(`.btn-action[data-action="${action}"]`).classList.add('active');
    
    // Atualizar labels e botão
    const actionLabel = document.getElementById('bankerActionLabel');
    const actionBtn = document.getElementById('bankerActionBtn');
    
    if (action === 'send') {
        actionLabel.textContent = 'Para quem deseja enviar dinheiro?';
        actionBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Transferir';
        actionBtn.className = 'btn btn-success btn-banker-action';
    } else {
        actionLabel.textContent = 'De quem deseja receber/cobrar?';
        actionBtn.innerHTML = '<i class="fas fa-hand-holding-usd"></i> Solicitar Pagamento';
        actionBtn.className = 'btn btn-warning btn-banker-action receive-mode';
    }
    
    updateBankerButtonState();
}

// NOVO: Atualizar destinos para o banqueiro (CORRIGIDA)
function updateBankerDestinations() {
    const container = document.getElementById('bankerDestinations');
    if (!container) {
        console.log('❌ Container do banqueiro não encontrado');
        return;
    }

    container.innerHTML = '';

    // Verificar se há jogadores
    if (Object.keys(players).length === 0) {
        container.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 20px; color: #95a5a6;">
                <i class="fas fa-users"></i><br>
                Nenhum jogador cadastrado
            </div>
        `;
        return;
    }

    console.log('🎯 Atualizando destinos do banqueiro. Modo:', bankerAction);
    console.log('👥 Jogadores disponíveis:', Object.keys(players).length);

    // CORREÇÃO: Adicionar TODOS os jogadores, incluindo o banqueiro
    for (const playerId in players) {
        const player = players[playerId];
        const isSelected = bankerSelectedPlayer === playerId;
        const isBanker = playerId === bankerId;
        
        const playerCard = document.createElement('div');
        playerCard.className = `player-mini-card ${isBanker ? 'banker-card' : ''} ${isSelected ? 'selected' : ''}`;
        playerCard.setAttribute('data-player-id', playerId);
        playerCard.innerHTML = `
            <div class="player-mini-avatar">${player.name.charAt(0).toUpperCase()}</div>
            <div class="player-mini-name">${player.name}${isBanker ? ' (Banqueiro)' : ''}</div>
            <div class="player-mini-balance">R$ ${player.balance}</div>
        `;
        playerCard.addEventListener('click', () => selectBankerDestination(playerId, playerCard));
        container.appendChild(playerCard);
        
        console.log(`✅ Adicionado jogador: ${player.name} (${playerId}) - Banqueiro: ${isBanker}`);
    }

    console.log('🎯 Destinos do banqueiro atualizados. Total:', Object.keys(players).length);
}

// NOVO: Selecionar destino do banqueiro
function selectBankerDestination(playerId, element) {
    // Remover seleção anterior
    document.querySelectorAll('#bankerDestinations .player-mini-card').forEach(card => {
        card.classList.remove('selected');
    });

    // Selecionar novo destino
    bankerSelectedPlayer = playerId;
    element.classList.add('selected');

    console.log('🎯 Destino do banqueiro selecionado:', playerId);
    updateBankerCalculator();
    updateBankerButtonState();
}

// NOVO: Atualizar valor do banqueiro
function updateBankerAmount(change) {
    const newAmount = bankerAmount + change;
    
    // Validar limites
    if (newAmount < 0) {
        bankerAmount = 0;
    } else {
        bankerAmount = newAmount;
    }

    updateBankerDisplay();
    updateBankerButtonState();
}

// NOVO: Atualizar display do banqueiro
function updateBankerDisplay() {
    const amountValue = document.getElementById('bankerAmountValue');
    const clearBtn = document.getElementById('bankerClearAmountBtn');
    const transactionValue = document.getElementById('bankerTransactionValue');

    if (amountValue) {
        amountValue.textContent = `R$ ${bankerAmount}`;
        amountValue.style.color = bankerAmount > 0 ? 'var(--success)' : '#95a5a6';
    }

    if (clearBtn) {
        clearBtn.style.display = bankerAmount > 0 ? 'block' : 'none';
    }

    if (transactionValue) {
        transactionValue.textContent = bankerAmount;
    }

    updateBankerCalculator();
}

// NOVO: Atualizar calculadora do banqueiro
function updateBankerCalculator() {
    const currentBalanceElem = document.getElementById('playerCurrentBalance');
    const newBalanceElem = document.getElementById('playerNewBalance');
    const bankruptWarning = document.getElementById('bankruptWarning');

    if (!bankerSelectedPlayer || !players[bankerSelectedPlayer]) {
        if (currentBalanceElem) currentBalanceElem.textContent = '0';
        if (newBalanceElem) newBalanceElem.textContent = '0';
        if (bankruptWarning) bankruptWarning.style.display = 'none';
        return;
    }

    const player = players[bankerSelectedPlayer];
    const currentBalance = player.balance;
    let newBalance;

    if (bankerAction === 'send') {
        // Enviar: jogador recebe dinheiro
        newBalance = currentBalance + bankerAmount;
    } else {
        // Receber: jogador paga dinheiro
        newBalance = currentBalance - bankerAmount;
    }

    if (currentBalanceElem) currentBalanceElem.textContent = currentBalance;
    if (newBalanceElem) {
        newBalanceElem.textContent = Math.max(0, newBalance);
        if (newBalance < 0) {
            newBalanceElem.style.color = 'var(--danger)';
            newBalanceElem.textContent = '0 (FALIDO)';
        } else {
            newBalanceElem.style.color = '';
        }
    }

    // Mostrar aviso de falência
    if (bankruptWarning) {
        if (newBalance < 0) {
            bankruptWarning.style.display = 'block';
        } else {
            bankruptWarning.style.display = 'none';
        }
    }
}

// NOVO: Atualizar estado do botão do banqueiro
function updateBankerButtonState() {
    const actionBtn = document.getElementById('bankerActionBtn');
    if (!actionBtn) return;

    const isValid = bankerSelectedPlayer && bankerAmount > 0;
    
    actionBtn.disabled = !isValid;
    
    if (isValid) {
        if (bankerAction === 'send') {
            actionBtn.innerHTML = `<i class="fas fa-paper-plane"></i> Transferir R$ ${bankerAmount}`;
        } else {
            actionBtn.innerHTML = `<i class="fas fa-hand-holding-usd"></i> Solicitar R$ ${bankerAmount}`;
        }
    } else {
        if (bankerAction === 'send') {
            actionBtn.innerHTML = `<i class="fas fa-paper-plane"></i> Transferir`;
        } else {
            actionBtn.innerHTML = `<i class="fas fa-hand-holding-usd"></i> Solicitar Pagamento`;
        }
    }
}

// NOVO: Handler para ação do banqueiro (COMPLETAMENTE CORRIGIDA)
function handleBankerAction() {
    if (!bankerSelectedPlayer || bankerAmount <= 0) {
        showError('Selecione um jogador e um valor válido!');
        return;
    }

    const targetPlayer = players[bankerSelectedPlayer];
    if (!targetPlayer) {
        showError('Jogador não encontrado!');
        return;
    }

    console.log('🏦 Ação do banqueiro:', {
        action: bankerAction,
        targetPlayer: targetPlayer.name,
        amount: bankerAmount,
        isSelf: bankerSelectedPlayer === bankerId
    });

    // CORREÇÃO: Tratamento especial para o banqueiro agindo sobre si mesmo
    if (bankerSelectedPlayer === bankerId) {
        if (bankerAction === 'send') {
            // Banqueiro enviando dinheiro para si mesmo
            handleBankerSelfTransfer(bankerAmount);
        } else {
            // Banqueiro cobrando a si mesmo
            handleBankerSelfCharge(bankerAmount);
        }
    } else {
        // Ações normais com outros jogadores
        if (bankerAction === 'send') {
            // Enviar dinheiro do banco para outro jogador
            requestBankTransferVisual(bankerSelectedPlayer, bankerAmount);
        } else {
            // Cobrar/receber dinheiro de outro jogador
            requestBankChargeVisual(bankerSelectedPlayer, bankerAmount);
        }
    }
}

// NOVA FUNÇÃO: Banqueiro cobrando a si mesmo (COM SOM)
function handleBankerSelfCharge(amount) {
    console.log('💳 Banqueiro cobrando a si mesmo:', amount);
    
    database.ref(`players/${bankerId}`).once('value')
        .then(snap => {
            if (!snap.exists()) {
                showError('Jogador não encontrado!');
                playErrorSound();
                return;
            }
            
            const player = snap.val();
            const newBalance = Math.max(0, player.balance - amount);
            const willBeBankrupt = (player.balance - amount) < 0;
            
            const description = willBeBankrupt 
                ? `Banco cobrou R$ ${amount} de ${player.name} (FALIDO)`
                : `Banco cobrou R$ ${amount} de ${player.name}`;
            
            return Promise.all([
                database.ref(`players/${bankerId}/balance`).set(newBalance),
                database.ref('transactions').push({
                    type: 'bank_charge',
                    fromPlayer: bankerId,
                    toPlayer: 'BANK',
                    amount: amount,
                    timestamp: Date.now(),
                    description: description
                })
            ]);
        })
        .then(() => {
            // CORREÇÃO: Som de caixa registradora para quem PAGA (o próprio banqueiro)
            console.log('💰 Auto-cobrança - som tocando para quem paga:', bankerId);
            playCashRegisterSound(); // Banqueiro está PAGANDO ao banco
            const message = amount > players[bankerId]?.balance 
                ? `Cobrança de R$ ${amount} realizada! ${players[bankerId]?.name} ficou falido.`
                : `Cobrança de R$ ${amount} de ${players[bankerId]?.name} realizada com sucesso!`;
            showSuccess(message);
            resetBankerForm();
        })
        .catch(err => {
            console.error('Erro ao processar auto-cobrança:', err);
            playErrorSound();
            showError('Erro ao processar cobrança.');
        });
}

// NOVA FUNÇÃO: Banqueiro enviando dinheiro para si mesmo (COM SOM)
function handleBankerSelfTransfer(amount) {
    console.log('💸 Banqueiro enviando dinheiro para si mesmo:', amount);
    
    database.ref(`players/${bankerId}`).once('value')
        .then(snap => {
            if (!snap.exists()) {
                showError('Jogador não encontrado!');
                playErrorSound();
                return;
            }
            
            const player = snap.val();
            const newBalance = player.balance + amount;
            
            const description = `Banco transferiu R$ ${amount} para ${player.name}`;
            
            return Promise.all([
                database.ref(`players/${bankerId}/balance`).set(newBalance),
                database.ref('transactions').push({
                    type: 'bank_transfer',
                    fromPlayer: 'BANK',
                    toPlayer: bankerId,
                    amount: amount,
                    timestamp: Date.now(),
                    description: description
                })
            ]);
        })
        .then(() => {
            // CORREÇÃO: Som de moedas para quem RECEBE (o próprio banqueiro)
            console.log('💰 Auto-transferência - som tocando para quem recebe:', bankerId);
            playCoinSound(); // Banqueiro está RECEBENDO do banco
            showSuccess(`Transferência de R$ ${amount} para ${players[bankerId]?.name} realizada com sucesso!`);
            resetBankerForm();
        })
        .catch(err => {
            console.error('Erro ao processar auto-transferência:', err);
            playErrorSound();
            showError('Erro ao processar transferência.');
        });
}

// NOVO: Função para transferência visual do banco (CORRIGIDA)
function requestBankTransferVisual(toPlayerId, amount) {
    const pendingRef = database.ref(`pending/${toPlayerId}`).push();
    const toPlayer = players[toPlayerId];
    
    // CORREÇÃO: Descrição consistente
    const description = `Banco transferiu R$ ${amount} para ${toPlayer.name}`;
    
    const pendingObj = {
        type: 'bank_transfer',
        amount: amount,
        fromPlayer: bankerId,
        fromName: players[bankerId] ? players[bankerId].name : 'Banco',
        toPlayer: toPlayerId,
        toName: toPlayer.name,
        description: description,
        timestamp: Date.now()
    };
    
    pendingRef.set(pendingObj)
        .then(() => {
            showSuccess(`Transferência de R$ ${amount} enviada para ${toPlayer.name}!`);
            resetBankerForm();
        })
        .catch(err => {
            console.error('Erro criando bank transfer:', err);
            showError('Erro ao enviar transferência.');
        });
}

// NOVO: Função para cobrança visual do banco (CORRIGIDA)
function requestBankChargeVisual(fromPlayerId, amount) {
    const pendingRef = database.ref(`pending/${fromPlayerId}`).push();
    const fromPlayer = players[fromPlayerId];
    
    // Verificar se o jogador ficará falido
    const willBeBankrupt = (fromPlayer.balance - amount) < 0;
    
    // CORREÇÃO: Descrição consistente
    const description = willBeBankrupt 
        ? `Banco cobrou R$ ${amount} de ${fromPlayer.name} (FALIDO)`
        : `Banco cobrou R$ ${amount} de ${fromPlayer.name}`;
    
    const pendingObj = {
        type: 'bank_charge',
        amount: amount,
        fromPlayer: fromPlayerId,
        fromName: fromPlayer.name,
        toPlayer: bankerId,
        toName: players[bankerId] ? players[bankerId].name : 'Banco',
        description: description,
        timestamp: Date.now(),
        willBeBankrupt: willBeBankrupt
    };
    
    pendingRef.set(pendingObj)
        .then(() => {
            showSuccess(`Cobrança de R$ ${amount} enviada para ${fromPlayer.name}!`);
            resetBankerForm();
        })
        .catch(err => {
            console.error('Erro criando bank charge:', err);
            showError('Erro ao enviar cobrança.');
        });
}

// NOVO: Resetar formulário do banqueiro
function resetBankerForm() {
    bankerAmount = 0;
    bankerSelectedPlayer = null;
    
    // Remover seleção visual
    document.querySelectorAll('#bankerDestinations .player-mini-card').forEach(card => {
        card.classList.remove('selected');
    });
    
    updateBankerDisplay();
    updateBankerButtonState();
}

// NOVO: Atualizar sistema do banqueiro quando os jogadores mudam (COM MAIS DEBUG)
function updateBankerSystem() {
    console.log('🔄 Atualizando sistema do banqueiro...');
    
    // Verificar se o usuário atual é o banqueiro
    const isUserBanker = bankerId && players[bankerId] && players[bankerId].userId === currentUser?.uid;
    
    if (!isUserBanker) {
        console.log('❌ Usuário não é banqueiro, ignorando atualização do sistema do banqueiro');
        return;
    }
    
    console.log('✅ Atualizando sistema do banqueiro para:', players[bankerId]?.name);
    console.log('📊 Estado atual:', {
        bankerId: bankerId,
        currentUser: currentUser?.uid,
        playersCount: Object.keys(players).length,
        bankerPlayerExists: !!players[bankerId]
    });
    
    // Atualizar destinos
    updateBankerDestinations();
    
    // Atualizar display e calculadora
    updateBankerDisplay();
    updateBankerCalculator();
    updateBankerButtonState();
    
    // CORREÇÃO: Resetar seleção se o jogador selecionado não existir mais
    if (bankerSelectedPlayer && !players[bankerSelectedPlayer]) {
        bankerSelectedPlayer = null;
        document.querySelectorAll('#bankerDestinations .player-mini-card').forEach(card => {
            card.classList.remove('selected');
        });
    }
}

function receberViaQRCode() {
    const valor = transferAmount;

    if (!valor || valor <= 0) {
        alert("Informe um valor válido");
        return;
    }

    document.getElementById("qrcode").innerHTML = "";

    new QRCode(document.getElementById("qrcode"), {
        text: valor.toString(),
        width: 200,
        height: 200
    });

    document.getElementById("modalQr").style.display = "block";
}

let leitorPix = null;

function pagarViaQRCode() {
    alert(location.protocol); 
    const modal = document.getElementById("modalLeitorQr");
    modal.style.display = "block"; // 👈 MOSTRA PRIMEIRO

    // aguarda o DOM renderizar
    setTimeout(() => {
        leitorPix = new Html5Qrcode("leitorQr");

        leitorPix.start(
            { facingMode: "environment" },
            { fps: 10, qrbox: 250 },
            (texto) => {
                console.log("QR lido:", texto);
                alert("QR lido: " + texto);

                leitorPix.stop();
            },
            (erro) => {
                // ignorar erros de frame
            }
        );
    }, 300);
}

function processarPagamentoPix(valor) {
    if (!valor || valor <= 0) {
        alert("QR Code inválido");
        return;
    }

    document.getElementById("transferAmountValue").value = valor;

    // reutiliza a função que você já tem
    transferirValor("Pix");
}
s
function transferirValor(tipo = "") {
    const valor = document.getElementById("transferAmountValue").value;

    // ... sua lógica existente

    registrarHistorico(`Transferência de R$ ${valor}`, tipo);
}