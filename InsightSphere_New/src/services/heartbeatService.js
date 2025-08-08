class HeartbeatService {
  constructor() {
    this.interval = null;
    this.isRunning = false;
    this.serverUrl = 'http://localhost:8000/api/auth';
    this.lastPing = null;
    this.pingCount = 0;
  }

  start() {
    if (this.isRunning) {
      console.log('Heartbeat service is already running');
      return;
    }

    console.log('Starting heartbeat service...');
    this.isRunning = true;
    
    // Initial ping
    this.ping();
    
    // Set up interval for every 30 seconds
    this.interval = setInterval(() => {
      this.ping();
    }, 30000); // 30 seconds
  }

  stop() {
    if (!this.isRunning) {
      console.log('Heartbeat service is not running');
      return;
    }

    console.log('Stopping heartbeat service...');
    this.isRunning = false;
    
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  async ping() {
    try {
      const startTime = Date.now();
      
      const response = await fetch(`${this.serverUrl}/health`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        // Add a timeout of 5 seconds
        signal: AbortSignal.timeout(5000)
      });

      const endTime = Date.now();
      const latency = endTime - startTime;

      if (response.ok) {
        this.lastPing = new Date();
        this.pingCount++;
        
        console.log(`✅ Server ping successful (${latency}ms) - Ping #${this.pingCount}`);
        
        // Store ping data in localStorage for debugging
        const pingData = {
          timestamp: this.lastPing.toISOString(),
          latency,
          pingCount: this.pingCount,
          status: 'success'
        };
        
        localStorage.setItem('lastServerPing', JSON.stringify(pingData));
        
      } else {
        console.warn(`⚠️ Server ping failed with status: ${response.status}`);
        this.logPingError(`HTTP ${response.status}`);
      }
      
    } catch (error) {
      if (error.name === 'AbortError') {
        console.warn('⚠️ Server ping timeout (5s)');
        this.logPingError('Timeout');
      } else {
        console.error('❌ Server ping error:', error.message);
        this.logPingError(error.message);
      }
    }
  }

  logPingError(errorMessage) {
    const pingData = {
      timestamp: new Date().toISOString(),
      error: errorMessage,
      status: 'error'
    };
    
    localStorage.setItem('lastServerPing', JSON.stringify(pingData));
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      lastPing: this.lastPing,
      pingCount: this.pingCount
    };
  }

  // Method to manually trigger a ping (for testing)
  async manualPing() {
    console.log('Manual ping triggered...');
    await this.ping();
  }
}

// Create singleton instance
const heartbeatService = new HeartbeatService();

// Auto-start when the module is imported
if (typeof window !== 'undefined') {
  // Only start in browser environment
  window.addEventListener('load', () => {
    // Start heartbeat after page loads
    setTimeout(() => {
      heartbeatService.start();
    }, 2000); // Start 2 seconds after page load
  });

  // Stop heartbeat when page unloads
  window.addEventListener('beforeunload', () => {
    heartbeatService.stop();
  });
}

export default heartbeatService;
