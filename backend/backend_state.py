class BackendState:
    def __init__(self):
        self.capture_running = False
        self.capture_thread = None
        self.learning_start_time = None
        self.learning_active = False

        # RunTracker of the live capture (the latest one, even after it stops)
        self.current_run = None
        # True while a PCAP file is being analysed
        self.pcap_running = False
        # Last live-capture error (e.g. Npcap missing / no admin rights)
        self.last_error = None


state = BackendState()
