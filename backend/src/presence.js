// Einfache In-Memory-Präsenz: welche User-IDs gerade per Socket verbunden sind. Eine
// Person kann mit mehreren Tabs/Geräten gleichzeitig verbunden sein, daher pro User ein
// Set von Socket-IDs - "online" heißt: mindestens eine offene Verbindung übrig.
// Bewusst nur im Arbeitsspeicher (kein DB-Tabelle): Präsenz ist per Definition flüchtig
// und muss einen Neustart des Backends nicht überleben - alle Sockets sind dann eh weg
// und verbinden sich neu, was den Zustand automatisch korrekt neu aufbaut.
const onlineSockets = new Map(); // userId -> Set<socketId>

function markOnline(userId, socketId) {
  if (!onlineSockets.has(userId)) onlineSockets.set(userId, new Set());
  onlineSockets.get(userId).add(socketId);
}

// Gibt true zurück, wenn der User dadurch komplett offline gegangen ist (letzte
// Verbindung getrennt) - praktisch, um Presence-Updates nur bei echten Änderungen zu
// broadcasten statt bei jedem einzelnen Tab-Schließen.
function markOffline(userId, socketId) {
  const set = onlineSockets.get(userId);
  if (!set) return false;
  set.delete(socketId);
  if (set.size === 0) {
    onlineSockets.delete(userId);
    return true;
  }
  return false;
}

function isOnline(userId) {
  return onlineSockets.has(userId);
}

function onlineUserIds() {
  return Array.from(onlineSockets.keys());
}

module.exports = { markOnline, markOffline, isOnline, onlineUserIds };
