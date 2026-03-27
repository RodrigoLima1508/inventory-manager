const express = require('express');
const cors = require('cors');
const { open } = require('sqlite');
const sqlite3 = require('sqlite3');
const ping = require('ping');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const path = require('path');
const multer = require('multer');
const xlsx = require('xlsx');
const fs = require('fs');
const cron = require('node-cron');

// --- CONFIGURAÇÃO DE BACKUP ---
const realizarBackup = () => {
    const dataAtual = new Date().toISOString().replace(/[:.]/g, '-');
    const diretorioBackup = path.join(__dirname, 'backups');

    if (!fs.existsSync(diretorioBackup)) fs.mkdirSync(diretorioBackup);

    const destino = path.join(diretorioBackup, `backup-${dataAtual}.db`);

    try {
        fs.copyFileSync('./database.db', destino);
        console.log(`✅ Backup gerado com sucesso: ${destino}`);
    } catch (err) {
        console.error('❌ Erro ao realizar backup:', err);
    }
};

cron.schedule('30 12 * * *', () => {
    console.log('Executando backup agendado das 12h30...');
    realizarBackup();
}, {
    scheduled: true,
    timezone: "America/Sao_Paulo"
});

// --- APP SETUP ---
const app = express();
const upload = multer({ dest: 'uploads/' });
const SECRET = "chave_secreta_empresa_123";

function excelDateToJS(serial) {
    if (!serial) return "";
    if (typeof serial === 'string' && serial.includes('/')) return serial;
    if (typeof serial === 'number') {
        if (serial < 1) return new Date().toLocaleDateString('pt-BR');
        const date = new Date(Math.round((serial - 25569) * 86400 * 1000));
        if (date.getFullYear() < 1990) return new Date().toLocaleDateString('pt-BR');
        return date.toLocaleDateString('pt-BR');
    }
    return serial.toString();
}

app.use(cors());
app.use(express.json());

let db;

async function checkPrinters() {
    if (!db) return;
    const printers = await db.all('SELECT id, ip FROM printers');
    for (let p of printers) {
        if (!p.ip || p.ip.trim() === "") {
            await db.run('UPDATE printers SET online_status = ? WHERE id = ?', ['Disponível', p.id]);
            continue;
        }
        try {
            const res = await ping.promise.probe(p.ip, { timeout: 2 });
            const status = res.alive ? (res.time > 150 ? 'Instável' : 'Online') : 'Offline';
            await db.run('UPDATE printers SET online_status = ? WHERE id = ?', [status, p.id]);
        } catch (err) {
            console.error(`Erro ao pingar ${p.ip}:`, err);
        }
    }
}

// --- DATABASE E INICIALIZAÇÃO ---
(async () => {
    db = await open({ filename: './database.db', driver: sqlite3.Database });
    
    realizarBackup();

    // TABELA DE TERMOS DE ATIVOS
    await db.exec(`CREATE TABLE IF NOT EXISTS asset_terms (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        colaborador TEXT NOT NULL,
        tipo_ativo TEXT NOT NULL,
        modelo TEXT,
        termo_enviado TEXT DEFAULT 'Não',
        termo_assinado TEXT DEFAULT 'Não',
        anexado_mildesk TEXT DEFAULT 'Não',
        data_registro DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    await db.exec(`CREATE TABLE IF NOT EXISTS printers (
        id INTEGER PRIMARY KEY AUTOINCREMENT, 
        model TEXT, ip TEXT, serial TEXT, status TEXT, location TEXT, 
        online_status TEXT DEFAULT 'Pendente', obs TEXT
    )`);

    await db.exec(`CREATE TABLE IF NOT EXISTS printer_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        printer_id INTEGER, date TEXT, description TEXT,
        FOREIGN KEY(printer_id) REFERENCES printers(id) ON DELETE CASCADE
    )`);
    
    await db.exec(`CREATE TABLE IF NOT EXISTS stock_history (id INTEGER PRIMARY KEY AUTOINCREMENT, data_hora TEXT, mes TEXT, tipo_movimentacao TEXT, etiqueta_entrada INTEGER, etiqueta_saida INTEGER, ribbon_entrada INTEGER, ribbon_saida INTEGER)`);
    await db.exec(`CREATE TABLE IF NOT EXISTS stock_settings (item TEXT PRIMARY KEY, min_stock INTEGER)`);
    await db.exec(`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE, password TEXT, role TEXT DEFAULT 'read_only')`);

    await db.exec(`CREATE TABLE IF NOT EXISTS collectors (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        alcis_login TEXT,
        serial TEXT,
        mac TEXT,
        status TEXT DEFAULT 'Ativo',
        registration_date DATETIME DEFAULT CURRENT_TIMESTAMP,
        purchase_date DATETIME,
        location TEXT,
        modelo TEXT,
        lote_categoria TEXT
    )`);

    await db.exec(`CREATE TABLE IF NOT EXISTS collector_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        description TEXT NOT NULL,
        event_date DATETIME DEFAULT CURRENT_TIMESTAMP,
        collector_id INTEGER NOT NULL,
        FOREIGN KEY(collector_id) REFERENCES collectors(id) ON DELETE CASCADE
    )`);

    const settingsExist = await db.get('SELECT * FROM stock_settings LIMIT 1');
    if (!settingsExist) {
        await db.run('INSERT INTO stock_settings (item, min_stock) VALUES (?, ?)', ['Etiquetas', 130]);
        await db.run('INSERT INTO stock_settings (item, min_stock) VALUES (?, ?)', ['Ribbon', 20]);
    }

    // Usuário padrão Admin
    const adminExists = await db.get('SELECT * FROM users WHERE username = ?', ['admin']);
    if (!adminExists) {
        const hash = await bcrypt.hash('discra', 10);
        await db.run('INSERT INTO users (username, password) VALUES (?, ?)', ['admin', hash]);
    }

    setInterval(checkPrinters, 10000);
})();

// --- ROTAS API ---

// LOGIN (Corrigido para buscar qualquer usuário no banco)
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    try {
        const user = await db.get('SELECT * FROM users WHERE username = ?', [username]);
        if (user) {
            const validPassword = await bcrypt.compare(password, user.password);
            if (validPassword) {
                const token = jwt.sign({ id: user.id, user: user.username }, SECRET, { expiresIn: '8h' });
                return res.json({ token });
            }
        }
        res.status(401).json({ error: "Usuário ou senha inválidos!" });
    } catch (e) {
        res.status(500).send(e.message);
    }
});

// CRIAR NOVO USUÁRIO
app.post('/api/users/register', async (req, res) => {
    try {
        const { username, password } = req.body;
        console.log('Criando usuário:', username);
        
        if (!username || !password) {
            return res.status(400).json({ error: "Usuário e senha são obrigatórios" });
        }
        
        const userExists = await db.get('SELECT * FROM users WHERE username = ?', [username]);
        if (userExists) return res.status(400).json({ error: "Usuário já cadastrado" });

        const hashedPassword = await bcrypt.hash(password, 10);
        await db.run('INSERT INTO users (username, password) VALUES (?, ?)', [username, hashedPassword]);
        console.log('Usuário criado com sucesso:', username);
        res.status(201).json({ message: "Usuário criado com sucesso!" });
    } catch (e) {
        console.error('Erro ao criar usuário:', e);
        res.status(500).json({ error: e.message });
    }
});

// LISTAR USUÁRIOS
app.get('/api/users', async (req, res) => {
    try {
        const users = await db.all('SELECT id, username FROM users');
        res.json(users);
    } catch (e) {
        res.status(500).send(e.message);
    }
});

// EDITAR SENHA DE USUÁRIO
app.put('/api/users/:id', async (req, res) => {
    try {
        const { password } = req.body;
        if (!password) return res.status(400).json({ error: "Senha obrigatória" });
        
        const hashedPassword = await bcrypt.hash(password, 10);
        await db.run('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, req.params.id]);
        res.json({ message: "Senha atualizada com sucesso!" });
    } catch (e) {
        res.status(500).send(e.message);
    }
});

// EXCLUIR USUÁRIO
app.delete('/api/users/:id', async (req, res) => {
    try {
        const user = await db.get('SELECT username FROM users WHERE id = ?', [req.params.id]);
        if (user && user.username === 'admin') {
            return res.status(400).json({ error: "Não é possível excluir o usuário admin" });
        }
        await db.run('DELETE FROM users WHERE id = ?', [req.params.id]);
        res.json({ message: "Usuário excluído com sucesso!" });
    } catch (e) {
        res.status(500).send(e.message);
    }
});

// TERMOS DE ATIVOS
app.get('/api/terms', async (req, res) => res.json(await db.all('SELECT * FROM asset_terms ORDER BY id DESC')));
app.post('/api/terms', async (req, res) => {
    const { colaborador, tipo_ativo, modelo, termo_enviado, termo_assinado, anexado_mildesk } = req.body;
    await db.run(`INSERT INTO asset_terms (colaborador, tipo_ativo, modelo, termo_enviado, termo_assinado, anexado_mildesk) VALUES (?,?,?,?,?,?)`, 
    [colaborador, tipo_ativo, modelo, termo_enviado, termo_assinado, anexado_mildesk]);
    res.sendStatus(201);
});
app.delete('/api/terms/:id', async (req, res) => {
    await db.run('DELETE FROM asset_terms WHERE id = ?', [req.params.id]);
    res.sendStatus(200);
});

app.post('/api/terms/import', upload.single('file'), async (req, res) => {
    try {
        const workbook = xlsx.readFile(req.file.path);
        const data = xlsx.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);
        for (const row of data) {
            if (!row['Colaborador']) continue;
            await db.run(`INSERT INTO asset_terms (colaborador, tipo_ativo, modelo, termo_enviado, termo_assinado, anexado_mildesk) VALUES (?,?,?,?,?,?)`,
            [row['Colaborador'], row['Tipo de Ativo'], row['Modelo'] || '', row['Enviado'] || 'Não', row['Assinado'] || 'Não', row['Anexado'] || 'Não']);
        }
        res.json({ message: "Sucesso" });
    } catch (e) { res.status(500).send(e.message); }
});

// PRINTERS
app.get('/api/printers', async (req, res) => res.json(await db.all('SELECT * FROM printers')));
app.post('/api/printers', async (req, res) => {
    const { model, ip, serial, status, location, obs } = req.body;
    await db.run('INSERT INTO printers (model, ip, serial, status, location, obs) VALUES (?, ?, ?, ?, ?, ?)', [model, ip, serial, status, location, obs || '']);
    checkPrinters(); res.sendStatus(201);
});
app.delete('/api/printers/:id', async (req, res) => {
    await db.run('DELETE FROM printers WHERE id = ?', [req.params.id]);
    res.sendStatus(200);
});

// OCORRÊNCIAS
app.get('/api/printers/:id/events', async (req, res) => res.json(await db.all('SELECT * FROM printer_events WHERE printer_id = ? ORDER BY id DESC', [req.params.id])));
app.post('/api/printers/:id/events', async (req, res) => {
    const { date, description } = req.body;
    await db.run('INSERT INTO printer_events (printer_id, date, description) VALUES (?, ?, ?)', [req.params.id, date, description]);
    res.sendStatus(201);
});

// COLLECTORS
app.get('/api/collectors', async (req, res) => {
    try {
        const collectors = await db.all('SELECT * FROM collectors ORDER BY id DESC');
        const result = [];
        for (const c of collectors) {
            const events = await db.all('SELECT * FROM collector_events WHERE collector_id = ? ORDER BY event_date DESC LIMIT 1', [c.id]);
            result.push({
                ...c,
                last_event: events[0]?.description || 'Nenhum evento registrado',
                last_event_date: events[0]?.event_date || null
            });
        }
        res.json(result);
    } catch (e) { res.status(500).send(e.message); }
});

app.post('/api/collectors', async (req, res) => {
    try {
        const { name, alcis_login, serial, mac, status, purchase_date, location, modelo, lote_categoria, event } = req.body;
        const result = await db.run(
            `INSERT INTO collectors (name, alcis_login, serial, mac, status, purchase_date, location, modelo, lote_categoria) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [name, alcis_login, serial, mac, status, purchase_date, location, modelo, lote_categoria]
        );
        if (event) {
            await db.run('INSERT INTO collector_events (description, collector_id) VALUES (?, ?)', [event, result.lastID]);
        }
        res.sendStatus(201);
    } catch (e) { res.status(500).send(e.message); }
});

app.put('/api/collectors/:id', async (req, res) => {
    try {
        const { name, alcis_login, serial, mac, status, purchase_date, location, modelo, lote_categoria, event } = req.body;
        await db.run(
            `UPDATE collectors SET name = ?, alcis_login = ?, serial = ?, mac = ?, status = ?, purchase_date = ?, location = ?, modelo = ?, lote_categoria = ? WHERE id = ?`,
            [name, alcis_login, serial, mac, status, purchase_date, location, modelo, lote_categoria, req.params.id]
        );
        if (event) {
            await db.run('INSERT INTO collector_events (description, collector_id) VALUES (?, ?)', [event, req.params.id]);
        }
        res.json({ message: "Atualizado com sucesso!" });
    } catch (e) { res.status(500).send(e.message); }
});

app.delete('/api/collectors/:id', async (req, res) => {
    try {
        await db.run('DELETE FROM collectors WHERE id = ?', [req.params.id]);
        res.sendStatus(200);
    } catch (e) { res.status(500).send(e.message); }
});

app.get('/api/collectors/:id/events', async (req, res) => {
    try {
        const events = await db.all('SELECT * FROM collector_events WHERE collector_id = ? ORDER BY event_date DESC', [req.params.id]);
        res.json(events);
    } catch (e) { res.status(500).send(e.message); }
});

app.post('/api/collectors/:id/events', async (req, res) => {
    try {
        const { description } = req.body;
        await db.run('INSERT INTO collector_events (description, collector_id) VALUES (?, ?)', [description, req.params.id]);
        res.sendStatus(201);
    } catch (e) { res.status(500).send(e.message); }
});

app.put('/api/events/:id', async (req, res) => {
    try {
        const { description } = req.body;
        await db.run('UPDATE collector_events SET description = ?, event_date = CURRENT_TIMESTAMP WHERE id = ?', [description, req.params.id]);
        res.json({ message: "Atualizado com sucesso!" });
    } catch (e) { res.status(500).send(e.message); }
});

app.delete('/api/events/:id', async (req, res) => {
    try {
        await db.run('DELETE FROM collector_events WHERE id = ?', [req.params.id]);
        res.sendStatus(200);
    } catch (e) { res.status(500).send(e.message); }
});

app.post('/api/collectors/:id/status', async (req, res) => {
    try {
        const { status } = req.body;
        await db.run('UPDATE collectors SET status = ? WHERE id = ?', [status, req.params.id]);
        res.json({ message: "Status atualizado!" });
    } catch (e) { res.status(500).send(e.message); }
});

app.get('/api/collectors/stats/count', async (req, res) => {
    try {
        const total = await db.get('SELECT COUNT(*) as count FROM collectors');
        const statusCounts = await db.all('SELECT status, COUNT(*) as count FROM collectors GROUP BY status');
        const counts = { total: total.count };
        statusCounts.forEach(s => { counts[s.status] = s.count; });
        res.json(counts);
    } catch (e) { res.status(500).send(e.message); }
});

// STOCK
app.get('/api/stock', async (req, res) => {
    try {
        const settings = await db.all('SELECT * FROM stock_settings');
        const minLabels = settings.find(s => s.item === 'Etiquetas')?.min_stock || 130;
        const minRibbons = settings.find(s => s.item === 'Ribbon')?.min_stock || 20;
        const data = await db.get(`SELECT (SUM(CAST(IFNULL(etiqueta_entrada, 0) AS INTEGER)) - SUM(CAST(IFNULL(etiqueta_saida, 0) AS INTEGER))) as labels, (SUM(CAST(IFNULL(ribbon_entrada, 0) AS INTEGER)) - SUM(CAST(IFNULL(ribbon_saida, 0) AS INTEGER))) as ribbons FROM stock_history WHERE etiqueta_entrada != 13455 AND tipo_movimentacao IS NOT NULL AND tipo_movimentacao != 'null'`);
        const logs = await db.all(`SELECT * FROM stock_history WHERE etiqueta_entrada != 13455 AND tipo_movimentacao IS NOT NULL AND tipo_movimentacao != 'null' ORDER BY id DESC LIMIT 50`);
        res.json({ labels: { current: data.labels || 0, min: minLabels, percent: Math.round(((data.labels || 0) / minLabels) * 100) }, ribbons: { current: data.ribbons || 0, min: minRibbons, percent: Math.round(((data.ribbons || 0) / minRibbons) * 100) }, logs: logs || [] });
    } catch (e) { res.status(500).send(e.message); }
});

app.post('/api/stock/manual', async (req, res) => {
    try {
        const { data_hora, mes, tipo_movimentacao, etiqueta_entrada, etiqueta_saida, ribbon_entrada, ribbon_saida } = req.body;
        await db.run(`INSERT INTO stock_history (data_hora, mes, tipo_movimentacao, etiqueta_entrada, etiqueta_saida, ribbon_entrada, ribbon_saida) VALUES (?,?,?,?,?,?,?)`, [data_hora, mes, tipo_movimentacao, etiqueta_entrada, etiqueta_saida, ribbon_entrada, ribbon_saida]);
        res.sendStatus(201);
    } catch (e) { res.status(500).send(e.message); }
});

app.put('/api/stock/logs/:id', async (req, res) => {
    try {
        const { data_hora, tipo_movimentacao, etiqueta_entrada, etiqueta_saida, ribbon_entrada, ribbon_saida } = req.body;
        await db.run(`UPDATE stock_history SET data_hora = ?, tipo_movimentacao = ?, etiqueta_entrada = ?, etiqueta_saida = ?, ribbon_entrada = ?, ribbon_saida = ? WHERE id = ?`, 
            [data_hora, tipo_movimentacao, etiqueta_entrada || 0, etiqueta_saida || 0, ribbon_entrada || 0, ribbon_saida || 0, req.params.id]);
        res.json({ message: "Atualizado com sucesso!" });
    } catch (e) { res.status(500).send(e.message); }
});

app.use(express.static(path.join(__dirname, 'frontend', 'dist')));
app.get(/^(?!\/api).+/, (req, res) => { res.sendFile(path.join(__dirname, 'frontend', 'dist', 'index.html')); });

app.listen(7950, '0.0.0.0', () => console.log(`🚀 Serviço online na porta 7950`));