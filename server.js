const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = 3000;
const DATA_FILE = path.join(__dirname, 'data', 'tasks.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── helpers ──────────────────────────────────────────────────────────

function readData() {
    try {
        const raw = fs.readFileSync(DATA_FILE, 'utf-8');
        return raw.trim() ? JSON.parse(raw) : { users: [], tasks: [] };
    } catch {
        return { users: [], tasks: [] };
    }
}

function writeData(data) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function hashPassword(password) {
    return crypto.createHash('sha256').update(password).digest('hex');
}

const sessions = {};

function createToken() {
    return crypto.randomBytes(32).toString('hex');
}

function authenticate(req, res, next) {
    const token = req.headers['authorization'];
    if (!token || !sessions[token]) {
        return res.status(401).json({ error: 'Not authenticated.' });
    }
    req.username = sessions[token];
    next();
}

// ── auth routes ───────────────────────────────────────────────────────

app.post('/api/register', (req, res) => {
    const { username, password } = req.body;
    if (!username || !username.trim()) return res.status(400).json({ error: 'Username is required.' });
    if (!password || password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });

    const data = readData();
    if (data.users.find(u => u.username === username.trim())) {
        return res.status(409).json({ error: 'Username already taken.' });
    }

    data.users.push({ username: username.trim(), password: hashPassword(password) });
    writeData(data);
    res.json({ message: 'Account created successfully.' });
});

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username and password are required.' });

    const data = readData();
    const user = data.users.find(u => u.username === username.trim() && u.password === hashPassword(password));
    if (!user) return res.status(401).json({ error: 'Invalid username or password.' });

    const token = createToken();
    sessions[token] = user.username;
    res.json({ token, username: user.username });
});

app.post('/api/logout', authenticate, (req, res) => {
    const token = req.headers['authorization'];
    delete sessions[token];
    res.json({ message: 'Logged out.' });
});

// ── task routes ───────────────────────────────────────────────────────

app.get('/api/tasks', authenticate, (req, res) => {
    const data = readData();
    const tasks = data.tasks.filter(t => t.owner === req.username);
    res.json(tasks);
});

app.post('/api/tasks', authenticate, (req, res) => {
    const { title, description } = req.body;
    if (!title || !title.trim()) return res.status(400).json({ error: 'Task title is required.' });

    const data = readData();
    const task = {
        id: crypto.randomUUID(),
        owner: req.username,
        title: title.trim(),
        description: (description || '').trim(),
        completed: false,
        createdAt: new Date().toISOString()
    };
    data.tasks.push(task);
    writeData(data);
    res.status(201).json(task);
});

app.patch('/api/tasks/:id', authenticate, (req, res) => {
    const data = readData();
    const task = data.tasks.find(t => t.id === req.params.id && t.owner === req.username);
    if (!task) return res.status(404).json({ error: 'Task not found.' });

    const { title, description, completed } = req.body;
    if (title !== undefined) {
        if (!title.trim()) return res.status(400).json({ error: 'Title cannot be empty.' });
        task.title = title.trim();
    }
    if (description !== undefined) task.description = description.trim();
    if (completed !== undefined) task.completed = Boolean(completed);

    writeData(data);
    res.json(task);
});

app.delete('/api/tasks/:id', authenticate, (req, res) => {
    const data = readData();
    const index = data.tasks.findIndex(t => t.id === req.params.id && t.owner === req.username);
    if (index === -1) return res.status(404).json({ error: 'Task not found.' });

    data.tasks.splice(index, 1);
    writeData(data);
    res.json({ message: 'Task deleted.' });
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
    console.log('Press Ctrl+C to stop.');
});
