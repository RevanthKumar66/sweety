-- Sweety persistence foundation.
-- Identifiers are bigint identity values. Calendar dates use PostgreSQL date.
-- Slot identity uses stable storage keys, not mutable UI labels.

CREATE TABLE users (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name varchar(100) NOT NULL,
  email varchar(320) NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_email_unique UNIQUE (email),
  CONSTRAINT users_name_trimmed CHECK (name = btrim(name)),
  CONSTRAINT users_name_length CHECK (char_length(name) BETWEEN 1 AND 100),
  CONSTRAINT users_email_normalized CHECK (email = lower(btrim(email))),
  CONSTRAINT users_email_present CHECK (char_length(email) BETWEEN 3 AND 320),
  CONSTRAINT users_password_hash_present CHECK (char_length(password_hash) > 0)
);

CREATE TABLE glucose_readings (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  reading_date date NOT NULL,
  time_slot text NOT NULL,
  glucose_mg_dl integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT glucose_readings_slot_allowed CHECK (
    time_slot IN (
      'morning_fasting',
      'after_breakfast',
      'after_lunch',
      'after_dinner'
    )
  ),
  CONSTRAINT glucose_readings_value_range CHECK (glucose_mg_dl BETWEEN 40 AND 600),
  CONSTRAINT glucose_readings_user_date_slot_unique UNIQUE (user_id, reading_date, time_slot)
);

CREATE TABLE sessions (
  id text PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  verifier_hash text NOT NULL,
  csrf_token text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sessions_id_present CHECK (char_length(id) > 0),
  CONSTRAINT sessions_verifier_hash_present CHECK (char_length(verifier_hash) > 0),
  CONSTRAINT sessions_csrf_token_present CHECK (char_length(csrf_token) > 0),
  CONSTRAINT sessions_verifier_hash_unique UNIQUE (verifier_hash)
);

CREATE INDEX sessions_user_id_idx ON sessions (user_id);
CREATE INDEX sessions_expires_at_idx ON sessions (expires_at);
