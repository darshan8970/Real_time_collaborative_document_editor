const otEngine = require('./otEngine');

// Map of documentId -> Map of socketId -> userInfo
const activeRoomCollaborators = new Map();

function setupSocketIO(io) {
  io.on('connection', (socket) => {
    let currentDocumentId = null;
    let currentUserInfo = null;

    // Join document room
    socket.on('join-document', async ({ documentId, user }) => {
      if (!documentId) return;

      // If switching rooms on same socket, leave the previous room cleanly
      if (currentDocumentId && currentDocumentId !== documentId) {
        socket.leave(currentDocumentId);
        const prevMap = activeRoomCollaborators.get(currentDocumentId);
        if (prevMap) {
          prevMap.delete(socket.id);
          io.in(currentDocumentId).emit('presence-update', Array.from(prevMap.values()));
          io.in(currentDocumentId).emit('user-left', { socketId: socket.id });
        }
      }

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

      // Send initial document payload back to joining client (always plain ops array)
      socket.emit('load-document', {
        delta: { ops: docState.delta.ops || [] },
        version: docState.version,
        title: docState.title,
      });

      // Broadcast updated active collaborator list to room
      const collaboratorsList = Array.from(roomMap.values());
      io.in(documentId).emit('presence-update', collaboratorsList);

      // Replay existing collaborators' latest cursors to the newly joined socket
      for (const [peerSocketId, peerData] of roomMap.entries()) {
        if (peerSocketId !== socket.id && peerData.cursor) {
          socket.emit('cursor-update', {
            socketId: peerSocketId,
            user: peerData.user,
            range: peerData.cursor,
          });
        }
      }
    });

    // Handle real-time text edits via OT Engine
    socket.on('send-changes', async ({ documentId, delta, version, cursor }) => {
      if (!documentId || !delta) return;

      // Defensively ensure socket is in the room (e.g., after proxy reconnect)
      if (!socket.rooms.has(documentId)) {
        socket.join(documentId);
      }

      try {
        const deltaOps = Array.isArray(delta) ? delta : delta.ops || [];
        // Apply OT transformation
        const { transformedDelta, newVersion } = await otEngine.applyClientDelta(
          documentId,
          deltaOps,
          version,
          currentUserInfo
        );

        // Update sender's latest cursor right next to the typed text
        const roomMap = activeRoomCollaborators.get(documentId);
        if (cursor && roomMap && roomMap.has(socket.id)) {
          roomMap.get(socket.id).cursor = cursor;
        }

        // Acknowledge issuer with transformed version
        socket.emit('change-ack', { newVersion });

        // Broadcast transformed delta ops array, sender socketId, & exact cursor right next to the edit
        socket.to(documentId).emit('receive-changes', {
          delta: transformedDelta.ops || [],
          version: newVersion,
          user: currentUserInfo,
          socketId: socket.id,
          cursor: cursor || null,
        });
      } catch (err) {
        console.error('Error processing OT send-changes:', err);
        socket.emit('error', { message: 'Failed to process edit changes' });
      }
    });

    // Handle live cursor selection movement
    socket.on('cursor-move', ({ documentId, range, user }) => {
      if (!documentId || !range) return;

      if (!socket.rooms.has(documentId)) {
        socket.join(documentId);
      }

      const effectiveUser = user || currentUserInfo || {
        id: socket.id,
        name: 'Guest User',
        avatarColor: '#60A5FA',
      };

      const roomMap = activeRoomCollaborators.get(documentId);
      if (roomMap && roomMap.has(socket.id)) {
        const collab = roomMap.get(socket.id);
        collab.cursor = range;
        if (user) collab.user = user;
      }

      // Broadcast cursor range to other clients in room
      socket.to(documentId).emit('cursor-update', {
        socketId: socket.id,
        user: effectiveUser,
        range,
      });
    });

    // Handle title update event
    socket.on('title-update', ({ documentId, title }) => {
      if (!documentId) return;
      const docState = otEngine.documents.get(documentId);
      if (docState) {
        docState.title = title;
        otEngine.saveImmediately(documentId);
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
