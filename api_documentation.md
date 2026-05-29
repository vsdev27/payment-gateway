# Payment Processing Gateway - API Reference Manual

The Payment Processing Gateway exposes REST APIs to securely register users, tokenize card instruments, initiate transactions with idempotency protection, list transaction history, and extract performance metrics.

---

## 🔒 Security & Headers

### Base URL
By default, the server runs locally on:
`http://localhost:3000`

### Authentication
Endpoints marked with **Bearer Token** require a JSON Web Token (JWT) in the `Authorization` request header:
```http
Authorization: Bearer <your_jwt_access_token>
```

### Headers for Custom Gateways
The payment charge endpoint supports these headers to simulate various network/bank outcomes:

| Header Name | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `Idempotency-Key` | String | Optional | Unique key per transaction request. Safeguards against double charging when network failures occur. |
| `X-Mock-Bank-Scenario` | String | Optional | Simulates external gateway conditions. Valid values: `SUCCESS`, `INSUFFICIENT_FUNDS`, `INVALID_CARD`, `CARD_EXPIRED`, `TIMEOUT`, `RATE_LIMIT`, `SERVER_ERROR`, `CONNECTION_ERROR`. |

---

## 📡 Endpoints Specification

### 1. Authentication (Public)

#### ➔ Register User
Creates a new account and returns a login access token.
- **Endpoint**: `POST /api/auth/register`
- **Request Body**:
  ```json
  {
    "email": "user@example.com",
    "password": "securePassword123"
  }
  ```
- **Response (201 Created)**:
  ```json
  {
    "success": true,
    "statusCode": 201,
    "message": "User registered successfully",
    "data": {
      "user": {
        "id": "6a18645e20db45bdb88c999d",
        "email": "user@example.com"
      },
      "accessToken": "eyJhbGciOiJIUzI1NiIsIn..."
    }
  }
  ```

#### ➔ Login User
Authenticates a user and returns a token.
- **Endpoint**: `POST /api/auth/login`
- **Request Body**:
  ```json
  {
    "email": "user@example.com",
    "password": "securePassword123"
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "statusCode": 200,
    "message": "Login successful",
    "data": {
      "accessToken": "eyJhbGciOiJIUzI1NiIsIn..."
    }
  }
  ```

---

### 2. Cards (Authenticated)

#### ➔ Tokenize Card
Validates a card's PAN using the Luhn algorithm, checks expiration details, encrypts the PAN with AES-256-GCM, masks card info, and issues a token.
- **Endpoint**: `POST /api/cards`
- **Request Body**:
  ```json
  {
    "pan": "4242424242424242",
    "expMonth": 12,
    "expYear": 2028
  }
  ```
- **Response (201 Created)**:
  ```json
  {
    "success": true,
    "statusCode": 201,
    "message": "Card registered and tokenized successfully",
    "data": {
      "token": "tok_1a2b3c4d5e6f7g8h9i0j",
      "maskedPan": "4242 42** **** 4242",
      "brand": "Visa",
      "expMonth": 12,
      "expYear": 2028
    }
  }
  ```

#### ➔ List Cards
Lists all saved card instruments registered to the authenticated user.
- **Endpoint**: `GET /api/cards`
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "statusCode": 200,
    "message": "Cards listed successfully",
    "data": [
      {
        "id": "6a18645e20db45bdb88c999e",
        "token": "tok_1a2b3c4d5e6f7g8h9i0j",
        "maskedPan": "4242 42** **** 4242",
        "brand": "Visa",
        "expMonth": 12,
        "expYear": 2028,
        "createdAt": "2026-05-28T15:50:54.000Z"
      }
    ]
  }
  ```

---

### 3. Payments (Authenticated)

#### ➔ Create Payment
Executes a payment charge against a saved card token. Uses optimistic locking, state validations, and queues retries asynchronously via BullMQ if a transient bank scenario occurs.
- **Endpoint**: `POST /api/payments`
- **Request Body**:
  ```json
  {
    "cardToken": "tok_1a2b3c4d5e6f7g8h9i0j",
    "amount": 5000,
    "currency": "USD",
    "idempotencyKey": "unique-idempotency-key-string"
  }
  ```
- **Response (201 Created - Payment Completed)**:
  ```json
  {
    "success": true,
    "statusCode": 201,
    "message": "Payment successful",
    "data": {
      "id": "6a18645e20db45bdb88c999d",
      "cardToken": "tok_1a2b3c4d5e6f7g8h9i0j",
      "amount": 5000,
      "currency": "USD",
      "status": "CAPTURED",
      "statusHistory": [
        { "status": "INITIATED", "at": "2026-05-28T15:50:54.510Z", "note": "Transaction created" },
        { "status": "PROCESSING", "at": "2026-05-28T15:50:54.520Z", "note": "Calling acquirer bank" },
        { "status": "AUTHORIZED", "at": "2026-05-28T15:50:54.550Z", "note": "Authorized by acquirer bank" },
        { "status": "CAPTURED", "at": "2026-05-28T15:50:54.554Z", "note": "Funds captured successfully" }
      ],
      "acquirerRef": "mock_tok_1a2b_5000",
      "idempotencyKey": "unique-idempotency-key-string",
      "createdAt": "2026-05-28T15:50:54.510Z",
      "updatedAt": "2026-05-28T15:50:54.554Z"
    }
  }
  ```
- **Response (201 Created - Transient Timeout Retry Triggered)**:
  ```json
  {
    "success": true,
    "statusCode": 201,
    "message": "Payment successful",
    "data": {
      "id": "6a18645e20db45bdb88c99c3",
      "cardToken": "tok_1a2b3c4d5e6f7g8h9i0j",
      "amount": 2500,
      "currency": "USD",
      "status": "RETRYING",
      "statusHistory": [
        { "status": "INITIATED", "at": "2026-05-28T15:50:55.000Z", "note": "Transaction created" },
        { "status": "PROCESSING", "at": "2026-05-28T15:50:55.002Z", "note": "Calling acquirer bank" },
        { "status": "RETRYING", "at": "2026-05-28T15:50:55.005Z", "note": "Scheduled retry attempt 1" }
      ],
      "idempotencyKey": "unique-idempotency-key-string",
      "createdAt": "2026-05-28T15:50:55.000Z",
      "updatedAt": "2026-05-28T15:50:55.005Z"
    }
  }
  ```
- **Response (402 Payment Required - Declined)**:
  ```json
  {
    "success": false,
    "statusCode": 402,
    "message": "Insufficient funds",
    "data": {
      "id": "6a18645e20db45bdb88c99b0",
      "cardToken": "tok_1a2b3c4d5e6f7g8h9i0j",
      "amount": 5000,
      "currency": "USD",
      "status": "FAILED",
      "statusHistory": [
        { "status": "INITIATED", "at": "2026-05-28T15:50:54.710Z", "note": "Transaction created" },
        { "status": "PROCESSING", "at": "2026-05-28T15:50:54.720Z", "note": "Calling acquirer bank" },
        { "status": "FAILED", "at": "2026-05-28T15:50:54.752Z", "note": "Insufficient funds" }
      ],
      "errorCode": "INSUFFICIENT_FUNDS",
      "errorMessage": "Insufficient funds",
      "createdAt": "2026-05-28T15:50:54.710Z",
      "updatedAt": "2026-05-28T15:50:54.752Z"
    }
  }
  ```

#### ➔ Get Payment Details
Retrieves transaction attributes and the transition log records.
- **Endpoint**: `GET /api/payments/:id`
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "statusCode": 200,
    "message": "Transaction details retrieved",
    "data": {
      "id": "6a18645e20db45bdb88c999d",
      "cardToken": "tok_1a2b3c4d5e6f7g8h9i0j",
      "amount": 5000,
      "currency": "USD",
      "status": "CAPTURED",
      "statusHistory": [
        { "status": "INITIATED", "at": "2026-05-28T15:50:54.510Z" },
        { "status": "PROCESSING", "at": "2026-05-28T15:50:54.520Z" },
        { "status": "AUTHORIZED", "at": "2026-05-28T15:50:54.550Z" },
        { "status": "CAPTURED", "at": "2026-05-28T15:50:54.554Z" }
      ],
      "acquirerRef": "mock_tok_1a2b_5000",
      "createdAt": "2026-05-28T15:50:54.510Z",
      "updatedAt": "2026-05-28T15:50:54.554Z"
    }
  }
  ```

#### ➔ List Payments
Retrieves user transactions list with pagination and state filtering.
- **Endpoint**: `GET /api/payments?page=1&limit=20&state=CAPTURED`
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "statusCode": 200,
    "message": "Transactions listed",
    "data": [
      {
        "id": "6a18645e20db45bdb88c999d",
        "cardToken": "tok_1a2b3c4d5e6f7g8h9i0j",
        "amount": 5000,
        "currency": "USD",
        "status": "CAPTURED",
        "acquirerRef": "mock_tok_1a2b_5000",
        "createdAt": "2026-05-28T15:50:54.510Z"
      }
    ],
    "meta": {
      "total": 1,
      "page": 1,
      "limit": 20
    }
  }
  ```

---

### 4. Metrics & Diagnostics (Public)

#### ➔ Metrics Summary
Returns performance metrics in a quick JSON-formatted overview.
- **Endpoint**: `GET /api/metrics/summary`
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "statusCode": 200,
    "message": "Metrics summary",
    "data": {
      "totalProcessed": 10,
      "successful": 7,
      "failed": 3,
      "retriedCount": 2,
      "avgProcessingDurationMs": 142.5
    }
  }
  ```

#### ➔ Liveness Health Check
Simple check returning service responsiveness and time.
- **Endpoint**: `GET /api/health`
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "statusCode": 200,
    "message": "Liveness health check",
    "data": {
      "status": "healthy",
      "timestamp": "2026-05-28T15:52:57.000Z"
    }
  }
  ```
