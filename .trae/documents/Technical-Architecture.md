# 在线拼图游戏平台 - 技术架构文档

## 1. 架构设计

```mermaid
graph TB
    subgraph "客户端"
        A["HTML/CSS/JS"] --> B["Canvas拼图渲染"]
        A --> C["拖拽交互逻辑"]
        A --> D["计时器管理"]
        A --> E["本地状态管理"]
    end
    
    subgraph "服务器"
        F["Python HTTP Server"] --> G["API路由处理"]
        G --> H["拼图数据管理"]
        G --> I["排行榜数据存储"]
        G --> J["游戏进度存储"]
        G --> K["分享记录存储"]
    end
    
    subgraph "数据存储"
        L["JSON文件存储"]
    end
    
    E -->|AJAX| F
    H --> L
    I --> L
    J --> L
    K --> L
```

## 2. 技术描述

- **前端**: 原生HTML5 + CSS3 + JavaScript (ES6+)
  - Canvas API: 拼图块裁切和渲染
  - Drag & Drop API: 拼图块拖拽交换
  - LocalStorage: 客户端临时状态缓存
  - Fetch API: 与后端通信
  
- **后端**: Python 3.x 标准库
  - http.server: HTTP服务器
  - json: 数据序列化
  - urllib: URL解析
  - socketserver: 并发处理
  
- **数据存储**: JSON文件（无需数据库）
  - leaderboard.json: 排行榜数据
  - saves.json: 游戏进度保存
  - shares.json: 分享记录

## 3. 路由定义

| 路由 | 方法 | 用途 |
|------|------|------|
| / | GET | 主页面 |
| /share/{id} | GET | 分享页面 |
| /api/generate | POST | 生成拼图（仅记录坐标信息） |
| /api/save | POST | 保存游戏进度 |
| /api/load | GET | 加载游戏进度 |
| /api/leaderboard | GET | 获取排行榜 |
| /api/leaderboard | POST | 提交成绩 |
| /api/share | POST | 创建分享记录 |
| /api/share/{id} | GET | 获取分享记录 |

## 4. API定义

### 4.1 生成拼图
**POST /api/generate**
```typescript
Request: {
  imageUrl: string;
  difficulty: number; // 4-8
}

Response: {
  success: boolean;
  puzzleId: string;
  pieces: Array<{
    id: number;
    originalX: number;
    originalY: number;
    currentPos: number;
  }>;
}
```

### 4.2 保存进度
**POST /api/save**
```typescript
Request: {
  puzzleId: string;
  pieces: Array<{id: number; currentPos: number}>;
  elapsedTime: number;
  difficulty: number;
  imageUrl: string;
}

Response: {
  success: boolean;
  saveId: string;
}
```

### 4.3 加载进度
**GET /api/load**
```typescript
Response: {
  success: boolean;
  data?: {
    puzzleId: string;
    pieces: Array<{id: number; currentPos: number}>;
    elapsedTime: number;
    difficulty: number;
    imageUrl: string;
  }
}
```

### 4.4 排行榜
**GET /api/leaderboard?difficulty={n}**
```typescript
Response: {
  success: boolean;
  leaderboard: Array<{
    rank: number;
    time: number;
    difficulty: number;
    timestamp: number;
  }>;
}
```

**POST /api/leaderboard**
```typescript
Request: {
  time: number;
  difficulty: number;
  imageUrl: string;
}

Response: {
  success: boolean;
  rank: number;
}
```

### 4.5 分享
**POST /api/share**
```typescript
Request: {
  time: number;
  difficulty: number;
  imageUrl: string;
}

Response: {
  success: boolean;
  shareId: string;
}
```

## 5. 数据模型

### 5.1 数据模型定义

```mermaid
erDiagram
    PUZZLE_PIECE {
        int id
        int originalX
        int originalY
        int currentPos
    }
    
    GAME_SAVE {
        string saveId
        string puzzleId
        array pieces
        int elapsedTime
        int difficulty
        string imageUrl
        int timestamp
    }
    
    LEADERBOARD_ENTRY {
        int rank
        int time
        int difficulty
        string imageUrl
        int timestamp
    }
    
    SHARE_RECORD {
        string shareId
        int time
        int difficulty
        string imageUrl
        int timestamp
    }
```

### 5.2 数据存储格式

**leaderboard.json**
```json
{
  "4": [{"time": 120, "imageUrl": "...", "timestamp": 1234567890}],
  "5": [],
  "6": [],
  "7": [],
  "8": []
}
```

**saves.json**
```json
{
  "latest": {
    "puzzleId": "abc123",
    "pieces": [],
    "elapsedTime": 60,
    "difficulty": 4,
    "imageUrl": "...",
    "timestamp": 1234567890
  }
}
```

**shares.json**
```json
{
  "share123": {
    "time": 90,
    "difficulty": 4,
    "imageUrl": "...",
    "timestamp": 1234567890
  }
}
```

## 6. 核心算法

### 6.1 Fisher-Yates 洗牌算法
```javascript
function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}
```

### 6.2 拼图可解性检查
```javascript
function isSolvable(pieces, size) {
  let inversions = 0;
  for (let i = 0; i < pieces.length - 1; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      if (pieces[i] > pieces[j]) inversions++;
    }
  }
  // 对于偶数大小，需要考虑空白块位置
  return size % 2 === 1 ? inversions % 2 === 0 : true;
}
```

### 6.3 完成检测
```javascript
function isComplete(pieces) {
  return pieces.every((piece, index) => piece.id === index);
}
```
