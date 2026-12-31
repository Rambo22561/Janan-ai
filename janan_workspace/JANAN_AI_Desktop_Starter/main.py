"""JANAN AI — Phase 1 Desktop Entry Point (PySide6)"""
import sys
from PySide6.QtWidgets import QApplication, QMainWindow, QLabel, QVBoxLayout, QWidget
from PySide6.QtCore import Qt
import psutil


class JananMainWindow(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("JANAN AI — Phase 1 Desktop")
        self.resize(1100, 720)
        self.setStyleSheet("background-color: #040812; color: #E8F0FE;")

        container = QWidget()
        layout = QVBoxLayout(container)
        cpu = psutil.cpu_percent(interval=0.2)
        ram = psutil.virtual_memory().percent
        title = QLabel("JANAN AI — Online")
        title.setAlignment(Qt.AlignCenter)
        title.setStyleSheet("font-size: 28px; color: #22D3EE; font-weight: bold;")
        metrics = QLabel(f"CPU: {cpu}%   |   RAM: {ram}%")
        metrics.setAlignment(Qt.AlignCenter)
        metrics.setStyleSheet("font-size: 15px; color: #8BA0BE;")
        layout.addStretch()
        layout.addWidget(title)
        layout.addWidget(metrics)
        layout.addStretch()
        self.setCentralWidget(container)


if __name__ == "__main__":
    app = QApplication(sys.argv)
    win = JananMainWindow()
    win.show()
    sys.exit(app.exec())