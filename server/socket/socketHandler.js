const otEngine = require('./otEngine');

// Map of documentId -> Map of socketId -> userInfo
const activeRoomCollaborators = new Map();

function setupSocketIO(io) {
  io.on('connection', (socket) => {
    let currentDocumentId = null;
    let currentUserInfo = null;

    // Join document room
    socket.on('join-document', async ({ documentId, user }) => {
      currentDocumentId = documentId;
      currentUserInfo = user || {
        id: socket.id,
        name: 'Guest User',
        avatarColor: '#60A5FA',
      };

      socket.join(documentId);

      // Fetch or load initial document state from OT engine
      const docState = await otEngine.getOrLoadDocument(documentId);

      // Track collaborator in active room
      if (!activeRoomCollaborators.has(documentId)) {
        activeRoomCollaborators.set(documentId, new Map());
      }
      const roomMap = activeRoomCollaborators.get(documentId);
      roomMap.set(socket.id, {
        socketId: socket.id,
        user: currentUserInfo,
        cursor: null,
      });

      // Send initial document payload back to joining client
      socket.emit('load-document', {
        delta: docState.delta,
        version: docState.version,
        title: docState.title,
      });

      // Broadcast updated active collaborator list to room
      const collaboratorsList = Array.from(roomMap.values());
      io.in(documentId).emit('presence-update', collaboratorsList);
    });

    // Handle real-time text edits via OT Engine
    socket.on('send-changes', async ({ documentId, delta, version }) => {
      if (!documentId || !delta) return;

      try {
        // Apply OT transformation
        const { transformedDelta, newVersion } = await otEngine.applyClientDelta(
          documentId,
          delta,
          version,
          currentUserInfo
        );

        // Acknowledge issuer with transformed version
        socket.emit('change-ack', { newVersion });

        // Broadcast transformed delta & new version to all OTHER clients in document room
        socket.to(documentId).emit('receive-changes', {
          delta: transformedDelta,
          version: newVersion,
          user: currentUserInfo,
        });
      } catch (err) {
        console.error('Error processing OT send-changes:', err);
        socket.emit('error', { message: 'Failed to process edit changes' });
      }
    });

    // Handle live cursor selection movement
    socket.on('cursor-move', ({ documentId, range, user }) => {
      if (!documentId) return;

      const roomMap = activeRoomCollaborators.get(documentId);
      if (roomMap && roomMap.has(socket.id)) {
        const collab = roomMap.get(socket.id);
        collab.cursor = range;
      }

      // Broadcast cursor range to other clients in room
      socket.to(documentId).emit('cursor-update', {
        socketId: socket.id,
        user: user || currentUserInfo,
        range,
      });
    });

    // Handle title update event
    socket.on('title-update', ({ documentId, title }) => {
      if (!documentId) return;
      const docState = otEngine.documents.get(documentId);
      if (docState) {
        docState.title = title;
      }
      socket.to(documentId).emit('title-changed', { title });
    });

    // Handle user disconnect
    socket.on('disconnect', () => {
      if (currentDocumentId && activeRoomCollaborators.has(currentDocumentId)) {
        const roomMap = activeRoomCollaborators.get(currentDocumentId);
        roomMap.delete(socket.id);

        const remainingCollaborators = Array.from(roomMap.values());
        io.in(currentDocumentId).emit('presence-update', remainingCollaborators);
        io.in(currentDocumentId).emit('user-left', { socketId: socket.id });

        if (roomMap.size === 0) {
          activeRoomCollaborators.delete(currentDocumentId);
          otEngine.unloadDocument(currentDocumentId);
        }
      }
    });
  });
}

module.exports = setupSocketIO;
