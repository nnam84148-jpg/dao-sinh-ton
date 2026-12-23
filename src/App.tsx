
import { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import './App.css';
import { AuthScreen } from './AuthScreen';
import {
  AuthApiError,
  getCurrentUser,
  logoutAccount,
  type AccountUser,
} from './authApi';
import {
  getOrCreatePlayer,
  PlayerApiError,
  savePlayerPosition,
  sendPlayerHeartbeat,
  type PlayerState,
} from './playerApi';

type PlayerSyncCallbacks = {
  savePosition: (position: { x: number; y: number }) => Promise<PlayerState>;
  heartbeat: () => Promise<PlayerState>;
  onState: (player: PlayerState) => void;
  onError: (error: unknown) => void;
};

const PLAYER_FRAME_KEYS = Array.from(
  { length: 16 },
  (_, index) => `player_${String(index).padStart(2, '0')}`
);

const ISLAND_TERRAIN_KEYS = [
  ...Array.from({ length: 30 }, (_, index) =>
    `terrain_tile_${String(index + 1).padStart(2, '0')}`
  ),
  'shoreline_large'
];

const ISLAND_OBJECT_KEYS = Array.from(
  { length: 45 },
  (_, index) => `object_${String(index + 1).padStart(2, '0')}`
);

type IslandPlacement = {
  key: string;
  x: number;
  y: number;
  scale: number;
};

const TREE_PLACEMENTS: IslandPlacement[] = [
  { key: 'object_01', x: 450, y: 400, scale: 0.34 },
  { key: 'object_02', x: 550, y: 330, scale: 0.33 },
  { key: 'object_03', x: 1050, y: 400, scale: 0.34 },
  { key: 'object_06', x: 1200, y: 550, scale: 0.45 },
  { key: 'object_01', x: 400, y: 750, scale: 0.3 },
  { key: 'object_02', x: 600, y: 850, scale: 0.3 },
  { key: 'object_03', x: 1000, y: 850, scale: 0.32 },
  { key: 'object_06', x: 1150, y: 750, scale: 0.43 },
  { key: 'object_06', x: 800, y: 350, scale: 0.42 },
  { key: 'object_01', x: 900, y: 950, scale: 0.32 },
  { key: 'object_03', x: 700, y: 500, scale: 0.3 },
  { key: 'object_02', x: 1100, y: 600, scale: 0.3 }
];

const ROCK_PLACEMENTS: IslandPlacement[] = [
  { key: 'object_12', x: 500, y: 600, scale: 0.34 },
  { key: 'object_13', x: 1100, y: 300, scale: 0.32 },
  { key: 'object_14', x: 700, y: 950, scale: 0.34 },
  { key: 'object_15', x: 1250, y: 800, scale: 0.28 },
  { key: 'object_16', x: 350, y: 550, scale: 0.32 }
];

const PLANT_PLACEMENTS: IslandPlacement[] = [
  { key: 'object_08', x: 520, y: 470, scale: 0.35 },
  { key: 'object_09', x: 970, y: 470, scale: 0.35 },
  { key: 'object_10', x: 500, y: 330, scale: 0.45 },
  { key: 'object_10', x: 360, y: 600, scale: 0.38 },
  { key: 'object_19', x: 550, y: 650, scale: 0.55 },
  { key: 'object_21', x: 1300, y: 650, scale: 0.48 },
  { key: 'object_21', x: 860, y: 430, scale: 0.38 },
  { key: 'object_22', x: 1200, y: 650, scale: 0.5 },
  { key: 'object_23', x: 1080, y: 350, scale: 0.5 },
  { key: 'object_25', x: 470, y: 880, scale: 0.5 },
  { key: 'object_25', x: 1250, y: 500, scale: 0.4 },
  { key: 'object_27', x: 800, y: 500, scale: 0.55 },
  { key: 'object_28', x: 930, y: 600, scale: 0.55 },
  { key: 'object_28', x: 600, y: 700, scale: 0.42 },
  { key: 'object_29', x: 1050, y: 950, scale: 0.65 },
  { key: 'object_30', x: 1120, y: 920, scale: 0.65 },
  { key: 'object_32', x: 480, y: 920, scale: 0.6 },
  { key: 'object_37', x: 740, y: 650, scale: 0.5 },
  { key: 'object_37', x: 600, y: 500, scale: 0.34 },
  { key: 'object_39', x: 900, y: 580, scale: 0.55 },
  { key: 'object_39', x: 980, y: 710, scale: 0.4 },
  { key: 'object_40', x: 1120, y: 700, scale: 0.36 },
  { key: 'object_43', x: 1300, y: 460, scale: 0.5 },
  { key: 'terrain_tile_24', x: 350, y: 700, scale: 0.48 },
  { key: 'terrain_tile_25', x: 1320, y: 930, scale: 0.48 }
];

const PEBBLE_PLACEMENTS: IslandPlacement[] = [
  { key: 'terrain_tile_20', x: 350, y: 155, scale: 0.32 },
  { key: 'terrain_tile_21', x: 800, y: 135, scale: 0.34 },
  { key: 'terrain_tile_22', x: 1240, y: 160, scale: 0.32 },
  { key: 'terrain_tile_23', x: 1430, y: 560, scale: 0.34 },
  { key: 'terrain_tile_20', x: 1370, y: 820, scale: 0.3 },
  { key: 'terrain_tile_21', x: 1170, y: 1030, scale: 0.32 },
  { key: 'terrain_tile_22', x: 450, y: 1030, scale: 0.32 },
  { key: 'terrain_tile_23', x: 165, y: 800, scale: 0.34 }
];

const STRUCTURE_PLACEMENTS: Array<IslandPlacement & {
  collisionWidth: number;
  collisionHeight: number;
}> = [
  { key: 'object_33', x: 650, y: 690, scale: 0.45, collisionWidth: 12, collisionHeight: 18 },
  { key: 'object_34', x: 700, y: 770, scale: 0.48, collisionWidth: 28, collisionHeight: 16 },
  { key: 'object_35', x: 810, y: 780, scale: 0.55, collisionWidth: 64, collisionHeight: 16 },
  { key: 'object_38', x: 930, y: 775, scale: 0.58, collisionWidth: 20, collisionHeight: 16 },
  { key: 'object_41', x: 1020, y: 790, scale: 0.42, collisionWidth: 14, collisionHeight: 22 },
  { key: 'object_42', x: 900, y: 880, scale: 0.38, collisionWidth: 52, collisionHeight: 14 },
  { key: 'object_45', x: 900, y: 810, scale: 0.48, collisionWidth: 32, collisionHeight: 14 }
];

class IslandScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private survivalHud!: Phaser.GameObjects.Graphics;
  private healthValueText!: Phaser.GameObjects.Text;
  private hungerValueText!: Phaser.GameObjects.Text;
  private initialPlayerState: PlayerState | null = null;
  private playerSync: PlayerSyncCallbacks | null = null;
  private lastSavedX = 0;
  private lastSavedY = 0;
  private nextPositionSaveAt = 0;
  private nextHeartbeatAt = 0;
  private positionSavePending = false;
  private heartbeatPending = false;

  private keys!: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
  };

  private facing = 'down';

  private readonly idleFrames: Record<string, string> = {
    down: PLAYER_FRAME_KEYS[0],
    right: PLAYER_FRAME_KEYS[4],
    up: PLAYER_FRAME_KEYS[8],
    left: PLAYER_FRAME_KEYS[12]
  };

  constructor() {
    super('IslandScene');
  }

  configurePlayer(player: PlayerState, sync: PlayerSyncCallbacks) {
    this.initialPlayerState = player;
    this.playerSync = sync;
  }

  private updateSurvivalHud(player: PlayerState) {
    const panelX = 16;
    const panelY = 82;
    const panelWidth = 270;
    const panelHeight = 94;
    const barX = 60;
    const barWidth = 212;
    const barHeight = 10;
    const health = Phaser.Math.Clamp(player.health, 0, 100);
    const hunger = Phaser.Math.Clamp(player.hunger, 0, 100);

    this.healthValueText.setText(`${Math.round(health)}/100`);
    this.hungerValueText.setText(`${Math.round(hunger)}/100`);

    this.survivalHud.clear();
    this.survivalHud.fillStyle(0x0b100d, 1);
    this.survivalHud.fillRect(panelX, panelY, panelWidth, panelHeight);
    this.survivalHud.fillStyle(0x17251d, 1);
    this.survivalHud.fillRect(
      panelX + 4,
      panelY + 4,
      panelWidth - 8,
      panelHeight - 8,
    );

    this.survivalHud.fillStyle(0x0b100d, 1);
    this.survivalHud.fillRect(barX - 2, 111, barWidth + 4, barHeight + 4);
    this.survivalHud.fillStyle(0x354239, 1);
    this.survivalHud.fillRect(barX, 113, barWidth, barHeight);
    this.survivalHud.fillStyle(0xd54747, 1);
    this.survivalHud.fillRect(
      barX,
      113,
      barWidth * (health / 100),
      barHeight,
    );

    this.survivalHud.fillStyle(0x0b100d, 1);
    this.survivalHud.fillRect(barX - 2, 153, barWidth + 4, barHeight + 4);
    this.survivalHud.fillStyle(0x354239, 1);
    this.survivalHud.fillRect(barX, 155, barWidth, barHeight);
    this.survivalHud.fillStyle(0xe4a13b, 1);
    this.survivalHud.fillRect(
      barX,
      155,
      barWidth * (hunger / 100),
      barHeight,
    );
  }

  private savePosition() {
    if (!this.playerSync || this.positionSavePending) return;

    const position = { x: this.player.x, y: this.player.y };
    if (Math.hypot(position.x - this.lastSavedX, position.y - this.lastSavedY) < 2) return;

    this.positionSavePending = true;
    void this.playerSync.savePosition(position)
      .then((player) => {
        this.lastSavedX = player.x;
        this.lastSavedY = player.y;
        this.updateSurvivalHud(player);
        this.playerSync?.onState(player);
      })
      .catch((error: unknown) => this.playerSync?.onError(error))
      .finally(() => {
        this.positionSavePending = false;
      });
  }

  private sendHeartbeat() {
    if (!this.playerSync || this.heartbeatPending) return;

    this.heartbeatPending = true;
    void this.playerSync.heartbeat()
      .then((player) => {
        this.updateSurvivalHud(player);
        this.playerSync?.onState(player);
      })
      .catch((error: unknown) => this.playerSync?.onError(error))
      .finally(() => {
        this.heartbeatPending = false;
      });
  }

  preload() {
    PLAYER_FRAME_KEYS.forEach((key) => {
      this.load.image(
        key,
        `/assets/player/player_frames_16_png/${key}.png`
      );
    });

    this.load.image('health-heart', '/assets/ui/health_heart.png');
    this.load.image('hunger-chicken-leg', '/assets/ui/hunger_chicken_leg.png');

    ISLAND_TERRAIN_KEYS.forEach((key) => {
      this.load.image(key, `/assets/island/${key}.png`);
    });

    ISLAND_OBJECT_KEYS.forEach((key) => {
      this.load.image(key, `/assets/island/${key}.png`);
    });
  }

  private addIslandImage(key: string, x: number, y: number, scale: number) {
    return this.add.image(x, y, key)
      .setOrigin(0.5, 1)
      .setScale(scale)
      .setDepth(y);
  }

  private createIslandGround() {
    const texture = this.textures.createCanvas('island-ground', 1600, 1200);

    if (!texture) {
      throw new Error('Unable to create the island ground texture.');
    }

    const context = texture.getContext();
    context.imageSmoothingEnabled = false;
    const sources = new Map<string, HTMLImageElement | HTMLCanvasElement>();

    const getSource = (key: string) => {
      const cached = sources.get(key);
      if (cached) return cached;

      const source = this.textures.get(key).getSourceImage();
      if (!(source instanceof HTMLImageElement) && !(source instanceof HTMLCanvasElement)) {
        throw new Error(`Unsupported island texture source: ${key}`);
      }

      sources.set(key, source);
      return source;
    };

    const makeBoundary = (
      centerX: number,
      centerY: number,
      radiusX: number,
      radiusY: number,
      phase: number,
      variation: number
    ): Array<[number, number]> => Array.from({ length: 72 }, (_, index) => {
      const angle = (index / 72) * Math.PI * 2;
      const wave = 1
        + variation * Math.sin(3 * angle + phase)
        + variation * 0.55 * Math.sin(5 * angle - phase)
        + variation * 0.3 * Math.cos(9 * angle + phase);
      const snap = (value: number) => Math.round(value / 6) * 6;

      return [
        snap(centerX + Math.cos(angle) * radiusX * wave),
        snap(centerY + Math.sin(angle) * radiusY * wave)
      ];
    });

    const traceBoundary = (points: Array<[number, number]>) => {
      context.beginPath();
      points.forEach(([x, y], index) => {
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.closePath();
    };

    const drawTileField = (
      keys: string[],
      spacing: number,
      stampSize: number,
      seed: number,
      boundary?: Array<[number, number]>,
      opacity = 0.35
    ) => {
      let state = seed >>> 0;
      const random = () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
      };

      context.save();
      if (boundary) {
        traceBoundary(boundary);
        context.clip();
      }
      context.globalAlpha = opacity;

      let row = 0;
      for (let y = -stampSize; y < 1200 + stampSize; y += spacing) {
        const rowOffset = row % 2 === 0 ? 0 : spacing / 2;
        for (let x = -stampSize; x < 1600 + stampSize; x += spacing) {
          const source = getSource(keys[Math.floor(random() * keys.length)]);
          const inset = 12;
          const sourceWidth = source.width - inset * 2;
          const sourceHeight = source.height - inset * 2;
          const size = stampSize * (0.94 + random() * 0.12);

          context.drawImage(
            source,
            inset,
            inset,
            sourceWidth,
            sourceHeight,
            x + rowOffset + (random() - 0.5) * 16,
            y + (random() - 0.5) * 16,
            size,
            size
          );
        }
        row += 1;
      }

      context.restore();
    };

    const oceanEdge = makeBoundary(800, 600, 680, 475, 0.4, 0.045);
    const grassEdge = makeBoundary(800, 600, 610, 405, 1.2, 0.025);
    const campEdge = makeBoundary(800, 790, 215, 125, 2.1, 0.11);

    context.fillStyle = '#258fc3';
    context.fillRect(0, 0, 1600, 1200);
    drawTileField(
      ['terrain_tile_16', 'terrain_tile_17', 'terrain_tile_18'],
      142,
      178,
      1601,
      undefined,
      0.18
    );

    context.save();
    traceBoundary(oceanEdge);
    context.clip();
    context.fillStyle = '#e8c879';
    context.fill();
    drawTileField(
      ['terrain_tile_11', 'terrain_tile_12', 'terrain_tile_13', 'terrain_tile_14', 'terrain_tile_15'],
      116,
      146,
      2211,
      oceanEdge,
      0.1
    );
    context.restore();

    context.save();
    traceBoundary(grassEdge);
    context.clip();
    context.fillStyle = '#78b94b';
    context.fill();
    drawTileField(
      [
        'terrain_tile_01', 'terrain_tile_03', 'terrain_tile_05', 'terrain_tile_07',
        'terrain_tile_02', 'terrain_tile_06', 'terrain_tile_08', 'terrain_tile_09',
        'terrain_tile_01', 'terrain_tile_03', 'terrain_tile_05', 'terrain_tile_07'
      ],
      112,
      142,
      3101,
      grassEdge,
      0.08
    );
    context.restore();

    const shoreline = getSource('terrain_tile_19');
    for (let index = 0; index < oceanEdge.length; index += 1) {
      const current = oceanEdge[index];
      const previous = oceanEdge[(index - 1 + oceanEdge.length) % oceanEdge.length];
      const next = oceanEdge[(index + 1) % oceanEdge.length];
      const tangent = Math.atan2(next[1] - previous[1], next[0] - previous[0]);
      const inset = 7;

      context.save();
      context.translate(current[0], current[1]);
      context.rotate(tangent);
      context.globalAlpha = 0.86;
      context.drawImage(
        shoreline,
        inset,
        40,
        shoreline.width - inset * 2,
        42,
        -46,
        -16,
        92,
        32
      );
      context.restore();
    }

    context.save();
    traceBoundary(campEdge);
    context.fillStyle = '#95633d';
    context.fill();
    drawTileField(['terrain_tile_10'], 84, 112, 4511, campEdge, 0.12);
    context.restore();

    texture.refresh();
  }

  create() {
    // Giới hạn bản đồ
    this.physics.world.setBounds(0, 0, 1600, 1200);
    const obstacleBodies: Phaser.Physics.Arcade.StaticBody[] = [];

    this.createIslandGround();
    this.add.image(800, 600, 'island-ground').setDepth(-3);

    TREE_PLACEMENTS.forEach(({ key, x, y, scale }) => {
      const tree = this.addIslandImage(key, x, y, scale);
      const width = Math.max(14, Math.round(tree.displayWidth * 0.22));
      const height = Math.max(14, Math.round(tree.displayHeight * 0.18));

      obstacleBodies.push(
        this.physics.add.staticBody(x - width / 2, y - height, width, height)
      );
    });

    ROCK_PLACEMENTS.forEach(({ key, x, y, scale }) => {
      const rock = this.addIslandImage(key, x, y, scale);
      const width = Math.round(rock.displayWidth * 0.68);
      const height = Math.max(10, Math.round(rock.displayHeight * 0.34));

      obstacleBodies.push(
        this.physics.add.staticBody(x - width / 2, y - height, width, height)
      );
    });

    PEBBLE_PLACEMENTS.forEach(({ key, x, y, scale }) => {
      this.addIslandImage(key, x, y, scale);
    });

    PLANT_PLACEMENTS.forEach(({ key, x, y, scale }) => {
      this.addIslandImage(key, x, y, scale);
    });

    STRUCTURE_PLACEMENTS.forEach(({
      key, x, y, scale, collisionWidth, collisionHeight
    }) => {
      this.addIslandImage(key, x, y, scale);
      obstacleBodies.push(
        this.physics.add.staticBody(
          x - collisionWidth / 2,
          y - collisionHeight,
          collisionWidth,
          collisionHeight
        )
      );
    });

    const directions = [
      { name: 'down', start: 0, end: 3 },
      { name: 'right', start: 4, end: 7 },
      { name: 'up', start: 8, end: 11 },
      { name: 'left', start: 12, end: 15 }
    ];

    directions.forEach((direction) => {
      this.anims.create({
        key: `walk-${direction.name}`,
        frames: PLAYER_FRAME_KEYS
          .slice(direction.start, direction.end + 1)
          .map((key) => ({ key, frame: 0 })),
        frameRate: 8,
        repeat: -1
      });
    });

    this.player = this.physics.add.sprite(
      this.initialPlayerState?.x ?? 800,
      this.initialPlayerState?.y ?? 600,
      PLAYER_FRAME_KEYS[0]
    );
    this.lastSavedX = this.player.x;
    this.lastSavedY = this.player.y;

    // Kích thước hiển thị
    this.player.setScale(0.28);

    // Vùng va chạm ở chân nhân vật
    const body = this.player.body as Phaser.Physics.Arcade.Body;

    body.setSize(50, 35);
    body.setOffset(
      (this.player.width - 50) / 2,
      this.player.height - 54
    );
    body.setCollideWorldBounds(true);

    this.physics.add.collider(this.player, obstacleBodies);
    this.player.setDepth(body.bottom);

    // Camera theo dõi nhân vật
    this.cameras.main.setBounds(0, 0, 1600, 1200);

    this.cameras.main.startFollow(
      this.player,
      true,
      0.08,
      0.08
    );

    // Điều khiển
    this.cursors = this.input.keyboard!.createCursorKeys();

    this.keys = this.input.keyboard!.addKeys(
      'W,A,S,D'
    ) as typeof this.keys;

    // Giao diện hướng dẫn
    this.add.text(20, 20, 'DAO SINH TON', {
      fontSize: '22px',
      color: '#ffffff',
      fontStyle: 'bold'
    }).setScrollFactor(0).setDepth(2000);

    this.add.text(20, 55, 'WASD / ARROWS: DI CHUYEN', {
      fontSize: '14px',
      color: '#ffffff'
    }).setScrollFactor(0).setDepth(2000);

    this.survivalHud = this.add.graphics()
      .setScrollFactor(0)
      .setDepth(2000);
    this.add.image(30, 96, 'health-heart')
      .setOrigin(0, 0)
      .setDisplaySize(24, 24)
      .setScrollFactor(0)
      .setDepth(2001);
    this.add.text(60, 91, 'HEALTH', {
      fontSize: '13px',
      color: '#f1e4bd',
      fontStyle: 'bold'
    }).setScrollFactor(0).setDepth(2001);
    this.healthValueText = this.add.text(272, 91, '', {
      fontSize: '13px',
      color: '#ffffff',
      fontStyle: 'bold'
    }).setOrigin(1, 0).setScrollFactor(0).setDepth(2001);
    this.add.image(30, 138, 'hunger-chicken-leg')
      .setOrigin(0, 0)
      .setDisplaySize(24, 24)
      .setScrollFactor(0)
      .setDepth(2001);
    this.add.text(60, 133, 'HUNGER', {
      fontSize: '13px',
      color: '#f1e4bd',
      fontStyle: 'bold'
    }).setScrollFactor(0).setDepth(2001);
    this.hungerValueText = this.add.text(272, 133, '', {
      fontSize: '14px',
      color: '#ffffff',
      fontStyle: 'bold'
    }).setOrigin(1, 0).setScrollFactor(0).setDepth(2001);
    if (this.initialPlayerState) {
      this.updateSurvivalHud(this.initialPlayerState);
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.savePosition, this);
  }

  // =================================
  // DI CHUYỂN NHÂN VẬT
  // =================================

  update(time: number) {
    const body = this.player.body as Phaser.Physics.Arcade.Body;

    const speed = 200;

    let vx = 0;
    let vy = 0;

    if (this.keys.A.isDown || this.cursors.left.isDown) vx -= 1;
    if (this.keys.D.isDown || this.cursors.right.isDown) vx += 1;
    if (this.keys.W.isDown || this.cursors.up.isDown) vy -= 1;
    if (this.keys.S.isDown || this.cursors.down.isDown) vy += 1;

    // Chuẩn hóa tốc độ di chuyển
    const direction = new Phaser.Math.Vector2(vx, vy).normalize();

    body.setVelocity(
      direction.x * speed,
      direction.y * speed
    );
    this.player.setDepth(body.bottom);

    // Xác định hướng nhìn
    if (vx < 0) {
      this.facing = 'left';
    } else if (vx > 0) {
      this.facing = 'right';
    } else if (vy < 0) {
      this.facing = 'up';
    } else if (vy > 0) {
      this.facing = 'down';
    }

    // Đang di chuyển
    if (vx !== 0 || vy !== 0) {
      this.player.anims.play(`walk-${this.facing}`, true);
    } else {
      this.player.anims.stop();
      this.player.setTexture(this.idleFrames[this.facing]);
    }

    if (time >= this.nextPositionSaveAt) {
      this.nextPositionSaveAt = time + 2000;
      this.savePosition();
    }

    if (time >= this.nextHeartbeatAt) {
      this.nextHeartbeatAt = time + 10000;
      this.sendHeartbeat();
    }
  }
}

function App() {
  const gameRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<
    'checking' | 'guest' | 'loading-player' | 'player-error' | 'playing'
  >('checking');
  const [account, setAccount] = useState<AccountUser | null>(null);
  const playerStateRef = useRef<PlayerState | null>(null);
  const [notice, setNotice] = useState('');
  const [feedback, setFeedback] = useState('');
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;

    async function restorePlayerSession() {
      try {
        const user = await getCurrentUser();
        if (!active) return;
        setAccount(user);
        setPhase('loading-player');

        const player = await getOrCreatePlayer();
        if (!active) return;
        playerStateRef.current = player;
        setPhase('playing');
      } catch (error: unknown) {
        if (!active) return;

        if (error instanceof AuthApiError) {
          setPhase('guest');
          if (error.status !== 401) {
            setFeedback(error.message);
          }
        } else {
          setPhase('player-error');
          setFeedback(
            error instanceof PlayerApiError
              ? error.message
              : 'Không thể tải dữ liệu nhân vật.',
          );
        }
      }
    }

    void restorePlayerSession();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const initialPlayer = playerStateRef.current;
    if (phase !== 'playing' || !gameRef.current || !initialPlayer) return;

    const gameInstanceId = crypto.randomUUID();
    const scene = new IslandScene();
    scene.configurePlayer(initialPlayer, {
      savePosition: savePlayerPosition,
      heartbeat: () => sendPlayerHeartbeat(gameInstanceId),
      onState: (player) => {
        playerStateRef.current = player;
        setFeedback('');
      },
      onError: (error) => {
        setFeedback(
          error instanceof PlayerApiError
            ? error.message
            : 'Không thể lưu trạng thái nhân vật.',
        );
      },
    });

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: gameRef.current,

      width: 960,
      height: 600,

      pixelArt: true,
      roundPixels: true,

      backgroundColor: '#298ac2',

      physics: {
        default: 'arcade',
        arcade: {
          debug: false
        }
      },

      scene: [scene],

      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH
      }
    });

    return () => game.destroy(true);
  }, [phase]);

  function handleAuthenticated(user: AccountUser, successNotice: string) {
    setAccount(user);
    setNotice(successNotice);
    setFeedback('');
    setPhase('loading-player');

    void getOrCreatePlayer()
      .then((player) => {
        playerStateRef.current = player;
        setPhase('playing');
      })
      .catch((error: unknown) => {
        setFeedback(
          error instanceof PlayerApiError
            ? error.message
            : 'Không thể tải dữ liệu nhân vật.',
        );
        setPhase('player-error');
      });
  }

  function retryPlayerLoad() {
    if (!account) return;

    setFeedback('');
    setPhase('loading-player');
    void getOrCreatePlayer()
      .then((player) => {
        playerStateRef.current = player;
        setPhase('playing');
      })
      .catch((error: unknown) => {
        setFeedback(
          error instanceof PlayerApiError
            ? error.message
            : 'Không thể tải dữ liệu nhân vật.',
        );
        setPhase('player-error');
      });
  }

  async function handleLogout() {
    setIsLoggingOut(true);

    try {
      await logoutAccount();
      setAccount(null);
      playerStateRef.current = null;
      setNotice('');
      setFeedback('');
      setPhase('guest');
    } catch (error) {
      setFeedback(
        error instanceof AuthApiError
          ? error.message
          : 'Khong the dang xuat. Vui long thu lai.',
      );
    } finally {
      setIsLoggingOut(false);
    }
  }

  if (phase === 'checking' || phase === 'loading-player') {
    return (
      <main className="auth-page">
        <section className="auth-card loading-card" aria-live="polite">
          <p className="eyebrow">DAO SINH TON</p>
          <h1>{phase === 'checking' ? 'DANG KIEM TRA PHIEN...' : 'DANG TAI NHAN VAT...'}</h1>
        </section>
      </main>
    );
  }

  if (phase === 'guest') {
    return <AuthScreen initialError={feedback} onAuthenticated={handleAuthenticated} />;
  }

  if (phase === 'player-error') {
    return (
      <main className="auth-page">
        <section className="auth-card loading-card" aria-labelledby="player-error-title">
          <p className="eyebrow">DAO SINH TON // PLAYER DATA</p>
          <h1 id="player-error-title">KHONG TAI DUOC NHAN VAT</h1>
          <p className="auth-message auth-message-error" role="alert">{feedback}</p>
          <button className="pixel-button auth-submit" onClick={retryPlayerLoad} type="button">
            THU LAI
          </button>
          <button
            className="text-button"
            disabled={isLoggingOut}
            onClick={handleLogout}
            type="button"
          >
            {isLoggingOut ? 'DANG DANG XUAT...' : 'DANG XUAT'}
          </button>
        </section>
      </main>
    );
  }

  if (!account) {
    return null;
  }

  return (
    <main className="game-page">
      <h1>DAO SINH TON</h1>

      <div className="account-bar">
        <span>Xin chao, <strong>{account.username}</strong></span>
        <button
          className="text-button"
          disabled={isLoggingOut}
          onClick={handleLogout}
          type="button"
        >
          {isLoggingOut ? 'DANG DANG XUAT...' : 'DANG XUAT'}
        </button>
      </div>

      {notice && <p className="account-notice" role="status">{notice}</p>}
      {feedback && <p className="auth-message auth-message-error" role="alert">{feedback}</p>}

      <div
        className="game-container"
        ref={gameRef}
      />

      <p>Su dung WASD hoac phim mui ten de di chuyen</p>
    </main>
  );
}

export default App;
