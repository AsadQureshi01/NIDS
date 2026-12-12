class BackendState:
    def __init__(self):
        self.capture_running = False
        self.capture_thread = None
        self.learning_start_time = None
        self.learning_active = False

state = BackendState()
