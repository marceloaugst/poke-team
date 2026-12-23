CREATE TABLE IF NOT EXISTS games (
  id   text PRIMARY KEY,
  name text NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS types (
  id   text PRIMARY KEY,
  name text NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS pokemon (
  id         integer PRIMARY KEY CHECK (id > 0),  -- número na Pokédex nacional
  name       text NOT NULL,
  sprite_url text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pokemon_types (
  pokemon_id integer  NOT NULL REFERENCES pokemon (id) ON DELETE CASCADE,
  slot       smallint NOT NULL CHECK (slot IN (1, 2)),
  type_id    text     NOT NULL REFERENCES types (id),
  PRIMARY KEY (pokemon_id, slot),
  UNIQUE (pokemon_id, type_id)
);

CREATE TABLE IF NOT EXISTS pokemon_games (
  pokemon_id integer NOT NULL REFERENCES pokemon (id) ON DELETE CASCADE,
  game_id    text    NOT NULL REFERENCES games (id),
  PRIMARY KEY (pokemon_id, game_id)
);

CREATE TABLE IF NOT EXISTS team_members (
  game_id    text        NOT NULL,
  slot       smallint    NOT NULL CHECK (slot BETWEEN 1 AND 6),
  pokemon_id integer     NOT NULL,
  added_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (game_id, slot),
  UNIQUE (game_id, pokemon_id),
  -- só entra no time quem existe naquele jogo
  FOREIGN KEY (pokemon_id, game_id) REFERENCES pokemon_games (pokemon_id, game_id)
);

CREATE TABLE IF NOT EXISTS favorites (
  pokemon_id integer     PRIMARY KEY REFERENCES pokemon (id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- anotação do usuário: a PokéAPI não tem rotas de Scarlet nem de Z-A
CREATE TABLE IF NOT EXISTS pokemon_locations (
  pokemon_id integer     NOT NULL,
  game_id    text        NOT NULL,
  location   text        NOT NULL CHECK (char_length(location) BETWEEN 1 AND 500),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pokemon_id, game_id),
  FOREIGN KEY (pokemon_id, game_id) REFERENCES pokemon_games (pokemon_id, game_id) ON DELETE CASCADE
);

ALTER TABLE team_members
  ADD COLUMN IF NOT EXISTS level smallint NOT NULL DEFAULT 50 CHECK (level BETWEEN 1 AND 100),
  ADD COLUMN IF NOT EXISTS nature text NOT NULL DEFAULT 'Hardy'
    CHECK (nature IN ('Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty', 'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax', 'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive', 'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash', 'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky'));

-- status digitados pelo usuário: { level, values }; NULL = calculados
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS stats jsonb;

-- golpes escolhidos por slot (4 posições, null = ideal); NULL = todos ideais
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS moves jsonb;

-- "user" é palavra reservada no PostgreSQL, por isso a tabela se chama users
CREATE TABLE IF NOT EXISTS users (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username        text        NOT NULL UNIQUE CHECK (char_length(username) BETWEEN 3 AND 40),
  password_hash   text        NOT NULL,
  failed_attempts integer     NOT NULL DEFAULT 0,
  locked_until    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text        PRIMARY KEY,
  user_id    integer     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

-- cada usuário tem os seus times, favoritos e anotações
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS user_id integer REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE team_members DROP CONSTRAINT IF EXISTS team_members_pkey;
ALTER TABLE team_members DROP CONSTRAINT IF EXISTS team_members_game_id_pokemon_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS team_members_user_slot ON team_members (user_id, game_id, slot);
CREATE UNIQUE INDEX IF NOT EXISTS team_members_user_pokemon ON team_members (user_id, game_id, pokemon_id);

ALTER TABLE favorites ADD COLUMN IF NOT EXISTS user_id integer REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE favorites DROP CONSTRAINT IF EXISTS favorites_pkey;
CREATE UNIQUE INDEX IF NOT EXISTS favorites_user_pokemon ON favorites (user_id, pokemon_id);

ALTER TABLE pokemon_locations ADD COLUMN IF NOT EXISTS user_id integer REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE pokemon_locations DROP CONSTRAINT IF EXISTS pokemon_locations_pkey;
CREATE UNIQUE INDEX IF NOT EXISTS pokemon_locations_user ON pokemon_locations (user_id, pokemon_id, game_id);

-- onde encontrar, importado da Bulbapedia (npm run db:bulbapedia); a anotação do usuário fica em pokemon_locations
CREATE TABLE IF NOT EXISTS pokemon_wild_locations (
  pokemon_id integer     NOT NULL,
  game_id    text        NOT NULL,
  location   text        NOT NULL,
  source_url text        NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pokemon_id, game_id),
  FOREIGN KEY (pokemon_id, game_id) REFERENCES pokemon_games (pokemon_id, game_id) ON DELETE CASCADE
);

-- itens importados da Bulbapedia (npm run db:items)
CREATE TABLE IF NOT EXISTS items (
  name       text        PRIMARY KEY,
  pocket     text        NOT NULL,
  sprite_url text        NOT NULL,
  source_url text        NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS item_locations (
  item_name text NOT NULL REFERENCES items (name) ON DELETE CASCADE,
  game_id   text NOT NULL REFERENCES games (id),
  location  text NOT NULL,
  PRIMARY KEY (item_name, game_id)
);

-- Rotas (Áreas) de Paldea com encontros, itens e líderes de Ginásio (Bulbapedia)
CREATE TABLE IF NOT EXISTS routes (
  id      text PRIMARY KEY,
  name    text NOT NULL,
  page    text NOT NULL,
  sort    integer NOT NULL,
  game    text NOT NULL DEFAULT 'sv',
  wild    jsonb NOT NULL DEFAULT '[]',
  fixed   jsonb NOT NULL DEFAULT '[]',
  tera    jsonb NOT NULL DEFAULT '[]',
  special jsonb NOT NULL DEFAULT '[]',
  items   jsonb NOT NULL DEFAULT '[]'
);

ALTER TABLE routes ADD COLUMN IF NOT EXISTS game text NOT NULL DEFAULT 'sv';

CREATE TABLE IF NOT EXISTS gym_leaders (
  id        text PRIMARY KEY,
  name      text NOT NULL,
  gym_type  text NOT NULL,
  town      text NOT NULL,
  route_id  text NOT NULL REFERENCES routes (id),
  badge     integer NOT NULL,
  team      jsonb NOT NULL DEFAULT '[]'
);

-- jogos importados pelo botão "Importar": { dex, routes, items, gyms }
CREATE TABLE IF NOT EXISTS imported_games (
  user_id     integer     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  game_id     text        NOT NULL REFERENCES games (id),
  data        jsonb       NOT NULL DEFAULT '{}',
  ready       boolean     NOT NULL DEFAULT false,
  imported_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, game_id)
);

-- Adversários do Z-A Royale (Legends: Z-A), um por rank
CREATE TABLE IF NOT EXISTS royale_opponents (
  id         text PRIMARY KEY,
  rank       text NOT NULL,
  name       text NOT NULL,
  class_name text NOT NULL DEFAULT '',
  location   text NOT NULL DEFAULT '',
  reward     text NOT NULL DEFAULT '',
  sort       integer NOT NULL,
  team       jsonb NOT NULL DEFAULT '[]'
);

-- progresso no perfil: cidade atual e insígnias de cada jogo
CREATE TABLE IF NOT EXISTS game_progress (
  user_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  game_id text    NOT NULL,
  city    text    NOT NULL DEFAULT '',
  badges  jsonb   NOT NULL DEFAULT '[]',
  PRIMARY KEY (user_id, game_id)
);

ALTER TABLE game_progress ADD COLUMN IF NOT EXISTS starter integer;

-- pokémon vistos e capturados em cada jogo
CREATE TABLE IF NOT EXISTS pokemon_marks (
  user_id    integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  game_id    text    NOT NULL,
  pokemon_id integer NOT NULL,
  status     text    NOT NULL CHECK (status IN ('seen', 'caught')),
  PRIMARY KEY (user_id, game_id, pokemon_id)
);

-- o PC guarda nível, natureza, status e golpes de quem saiu do time
ALTER TABLE pokemon_marks ADD COLUMN IF NOT EXISTS build jsonb;

-- itens das rotas já pegos
ALTER TABLE game_progress ADD COLUMN IF NOT EXISTS items jsonb NOT NULL DEFAULT '[]';
