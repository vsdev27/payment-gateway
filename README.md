# Premium Payment Processing Gateway

A high-performance, robust, and secure payment processing gateway simulation designed with Node.js, Express, TypeScript, Mongoose, and Redis/BullMQ. This system simulates a real-world payment gateway lifecycle, addressing critical distributed system challenges like idempotency, asynchronous retry logic with exponential backoff & jitter, concurrency control, and secure card tokenization.

---

## 🚀 Technology Stack

- **Runtime & Language**: Node.js & TypeScript
- **Framework**: Express.js
- **Database**: MongoDB (via Mongoose)
- **Message Broker & Queue**: Redis & BullMQ (for asynchronous background retries)
- **Testing**: Jest & Supertest (with in-memory MongoDB server)
- **Monitoring & Metrics**: Winston (JSON logging)

---

## 🛠️ Key Architectural Features

### 1. Payment Lifecycle & State Machine
The system transitions payments through strict lifecycle states:
`INITIATED` ➔ `PROCESSING` ➔ `RETRYING` ➔ `AUTHORIZED` ➔ `CAPTURED` ➔ `FAILED`.
A formal state machine (`PaymentStateMachine`) validates all state transitions to prevent inconsistent transaction lifecycles.

### 2. Idempotency Protection
To prevent double charging in distributed networks:
- Clients submit a unique `Idempotency-Key` header or body parameter.
- The database enforces a compound unique index on `{ userId: 1, idempotencyKey: 1 }` (ignoring null/empty keys).
- Concurrent identical requests yield the cached result of the original transaction rather than executing new bank charges.

### 3. Concurrency Control & Race Condition Handling
To prevent race conditions where a single payment might be processed multiple times concurrently:
- We employ **Optimistic Locking** using a version-based field (`version`) on the `PaymentTransaction` model.
- If two updates conflict, the database query fails atomic execution and throws a `CONFLICT` status.

### 4. Card Instrument Security & Tokenization
- Full credit card numbers (PANs) are validated using the **Luhn Algorithm** and masked to expose only the last 4 digits (e.g. `4242 42** **** 4242`).
- Card brands (Visa, Mastercard, Amex, etc.) are inferred automatically.
- Sensitive payment data is encrypted at rest using **AES-256-GCM** authenticated encryption prior to database storage.

### 5. Failure Recovery & Asynchronous BullMQ Retries
- Transient network or bank errors (timeouts, rate limits, server errors) trigger an automatic retry process.
- Retries are scheduled asynchronously using **BullMQ** backends with an **Exponential Backoff and Full Jitter** strategy.
- Permanent declines (e.g. `INSUFFICIENT_FUNDS`, `INVALID_CARD`) immediately stop retry attempts and update the transaction status to `FAILED`.

### 6. Mock Acquirer Gateway Simulation
The mock acquirer bank simulates actual gateway behaviors. The system allows header overrides (`X-Mock-Bank-Scenario`) to force specific bank conditions for testing:
- `SUCCESS`: Immediately authorizes and captures the payment.
- `INSUFFICIENT_FUNDS`: Declines the payment permanently (HTTP 402).
- `INVALID_CARD` / `CARD_EXPIRED`: Card validation errors (HTTP 400).
- `TIMEOUT` / `RATE_LIMIT` / `SERVER_ERROR` / `CONNECTION_ERROR`: Triggers retries.

---

## ⚙️ Project Setup & Configuration

### Prerequisites
Ensure you have the following installed on your machine:
- Node.js (v18+)
- MongoDB
- Redis Server (for BullMQ queue processing)

### Installation
1. Clone the repository and navigate to the project directory:
   ```bash
   cd payment-gateway
   ```
2. Install dependencies:
   ```bash
   npm install
   ```

### Environment Variables
Configure the environment variables by creating a `.env` file in the root directory (matching `.env.example`):
```env
PORT=3000
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/payment_gateway
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
JWT_SECRET=super_secret_jwt_key_change_me
ENCRYPTION_KEY=32_bytes_long_secret_key_hex_encoded_here
ALLOW_MOCK_BANK_HEADERS=true
RETRY_BASE_DELAY_MS=1000
RETRY_MAX_DELAY_MS=30000
```

### Running the App
- **Development Mode** (auto-reload):
  ```bash
  npm run dev
  ```
- **Production Mode** (compile and run):
  ```bash
  npm run build
  npm start
  ```

### Running Tests
Execute the comprehensive test suite (unit and integration tests) using:
```bash
npm.cmd test
```
*(Use `npm test` on macOS/Linux. On Windows, execution policies might block `npm.ps1`, so `npm.cmd` is recommended).*

---

## 📡 API Endpoints

### Authentication (Public)
- **POST `/api/auth/register`**: Registers a new user.
- **POST `/api/auth/login`**: Returns a JWT token.

### Cards (Authenticated)
- **POST `/api/cards`**: Securely tokenizes a credit card.
- **GET `/api/cards`**: Lists the authenticated user's registered card tokens.

### Payments (Authenticated)
- **POST `/api/payments`**: Initiates a payment process.
- **GET `/api/payments`**: Lists all payment transactions for the user (supports pagination and state filtering).
- **GET `/api/payments/:id`**: Gets full transaction details and state history.

### Observability & Metrics (Public)
- **GET `/api/metrics/summary`**: Returns JSON aggregate indicators (succeeded, failed, retried, average duration).
- **GET `/api/health`**: Simple health check endpoint.
