# Unitatea systemd a workerului Content Farm pe lab. Nu se editează direct:
# deploy/install.sh înlocuiește __DIR__, __USER__ și __NODE__ și o copiază în /etc/systemd/system/.
[Unit]
Description=Content Farm worker (coada de joburi Supabase)
After=network-online.target
Wants=network-online.target
# nu pornește până nu există credențialele Supabase în worker/.env
ConditionPathExists=__DIR__/.env

[Service]
User=__USER__
WorkingDirectory=__DIR__
EnvironmentFile=__DIR__/.env
ExecStart=__NODE__ --import tsx src/index.ts
Restart=always
RestartSec=5
# oprire curată: SIGTERM, workerul termină jobul curent
KillSignal=SIGTERM
TimeoutStopSec=300
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
