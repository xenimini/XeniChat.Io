const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.static(__dirname));

app.get('/', (req, res) => {
    res.sendFile(__dirname + '/client.html');
});

// Хранилища
const users = new Map();           // socket.id -> username
const userRooms = new Map();       // socket.id -> current room
const privateChats = new Map();    // 'user1-user2' -> roomId

io.on('connection', (socket) => {
    console.log('Подключился:', socket.id);

    // Присоединение пользователя
    socket.on('join', (username) => {
        users.set(socket.id, username);
        socket.username = username;
        
        // По умолчанию заходим в общий чат
        const generalRoom = 'general';
        socket.join(generalRoom);
        userRooms.set(socket.id, generalRoom);

        io.emit('users update', Array.from(users.values()));
        socket.emit('room joined', { room: generalRoom, isPrivate: false });
    });

    // Создание/присоединение к личному чату
    socket.on('start private chat', (targetUsername) => {
        const myUsername = socket.username;
        if (!myUsername || myUsername === targetUsername) return;

        const participants = [myUsername, targetUsername].sort();
        const roomId = `private_${participants[0]}_${participants[1]}`;

        socket.join(roomId);
        userRooms.set(socket.id, roomId);

        // Уведомляем второго участника
        for (let [id, user] of users) {
            if (user === targetUsername) {
                const targetSocket = io.sockets.sockets.get(id);
                if (targetSocket) {
                    targetSocket.join(roomId);
                    userRooms.set(id, roomId);
                    targetSocket.emit('room joined', { room: roomId, isPrivate: true, partner: myUsername });
                }
                break;
            }
        }

        socket.emit('room joined', { room: roomId, isPrivate: true, partner: targetUsername });
    });

    // Отправка сообщения
    socket.on('chat message', ({ room, message }) => {
        const username = socket.username || 'Аноним';
        const msgData = {
            username,
            message,
            time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
            room
        };

        io.to(room).emit('chat message', msgData);
    });

    // Получение списка пользователей для создания DM
    socket.on('get users', () => {
        socket.emit('users update', Array.from(users.values()));
    });

    socket.on('disconnect', () => {
        const username = users.get(socket.id);
        users.delete(socket.id);
        userRooms.delete(socket.id);
        io.emit('users update', Array.from(users.values()));
        console.log('Отключился:', username);
    });
});

const PORT = 3000;
server.listen(PORT, () => {
    console.log(`🚀 XeniChat.Io запущен → http://localhost:${PORT}`);
});