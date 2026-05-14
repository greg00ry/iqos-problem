interface User {
  id: number;
  email: string;
  phone: string;
  registeredAt: Date;
}

// --- Simulates database exception ---

class DatabaseError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = "DatabaseError";
    this.code = code;
  }
}

// --- User Repository (NO unique constraint on phone — duplicates allowed) ---

class UserRepository {
  private users: User[] = [];
  private nextId = 1;

  register(email: string, phone: string): User {
    // No UNIQUE on phone — duplicate phone numbers are allowed
    if (this.users.find((u) => u.email === email)) {
      throw new DatabaseError(
        `UNIQUE constraint failed: users.email — value "${email}" already exists`,
        "UNIQUE_CONSTRAINT_EMAIL"
      );
    }

    const user: User = {
      id: this.nextId++,
      email,
      phone,
      registeredAt: new Date(),
    };
    this.users.push(user);
    return user;
  }

  findByPhone(phone: string): User[] {
    return this.users.filter((u) => u.phone === phone);
  }

  findAll(): User[] {
    return [...this.users];
  }
}

// --- Registration service ---

class RegistrationService {
  constructor(private repo: UserRepository) {}

  register(email: string, phone: string): void {
    console.log(`  >> Registration attempt: email="${email}", phone="${phone}"`);
    try {
      const user = this.repo.register(email, phone);
      console.log(`  [OK] Registered successfully!`);
      console.log(`       id=${user.id}, email=${user.email}, phone=${user.phone}`);
    } catch (err) {
      if (err instanceof DatabaseError) {
        console.error(`  [DB ERROR] ${err.message}`);
        console.error(`             Error code: ${err.code}`);
      } else {
        throw err;
      }
    }
  }
}

// --- SMS Login exception ---

class DuplicatePhoneError extends Error {
  constructor(phone: string, public matches: User[]) {
    super(
      `Ambiguous login: found ${matches.length} users with phone "${phone}". Cannot send SMS.`
    );
    this.name = "DuplicatePhoneError";
  }
}

// --- SMS Login service ---

class SmsLoginService {
  constructor(private repo: UserRepository) {}

  sendLoginCode(phone: string): void {
    console.log(`  >> Login via SMS requested for phone: "${phone}"`);

    const matches = this.repo.findByPhone(phone);

    if (matches.length === 0) {
      console.error(`  [ERROR] No user found with phone "${phone}". SMS not sent.`);
      return;
    }

    if (matches.length > 1) {
      throw new DuplicatePhoneError(phone, matches);
    }

    const user = matches[0];
    console.log(`  [OK] Sending SMS code to ${user.phone} (user: ${user.email})`);
    console.log(`  [OK] SMS sent successfully.`);
  }
}

// --- demo main ---

function main() {
  const repo = new UserRepository();
  const registration = new RegistrationService(repo);
  const smsLogin = new SmsLoginService(repo);

  console.log("=".repeat(62));
  console.log("  DEMO: Duplicate phone number breaks SMS login");
  console.log("=".repeat(62));

  console.log("\n--- REGISTRATION ---\n");

  registration.register("jan.kowalski@gmail.com", "+48111222333");
  console.log();
  // Same phone, different email — no UNIQUE on phone, so it passes!
  registration.register("jan.kowalski@firma.pl", "+48111222333");
  console.log();
  registration.register("anna.nowak@example.com", "+48999888777");

  console.log("\n--- DATABASE STATE ---\n");
  const allUsers = repo.findAll();
  if (allUsers.length === 0) {
    console.log("  (no users)");
  } else {
    allUsers.forEach((u) =>
      console.log(`  id=${u.id} | email=${u.email} | phone=${u.phone}`)
    );
  }

  console.log("\n--- SMS LOGIN ATTEMPTS ---\n");

  // Anna — one user, works fine
  try {
    smsLogin.sendLoginCode("+48999888777");
  } catch (err) {
    if (err instanceof DuplicatePhoneError) {
      console.error(`  [DuplicatePhoneError] ${err.message}`);
      err.matches.forEach((u) => console.error(`    - id=${u.id}, email=${u.email}`));
    }
  }
  console.log();

  // Jan — two users with same phone → throws DuplicatePhoneError
  try {
    smsLogin.sendLoginCode("+48111222333");
   } catch (err) {
    if (err instanceof DuplicatePhoneError) {
      // fallback: send SMS to all duplicate accounts
      err.matches.forEach((u) => {
        console.warn(`  [FALLBACK] Sending SMS to all matched users: ${u.email}`);
        // sendSms(u.phone, code);
      });
    }
  }


  console.log("\n[CONCLUSION]");
  console.log("  Both registrations succeeded because there was no UNIQUE");
  console.log("  constraint on the phone column. At login time, the app");
  console.log("  queries by phone and gets 2 rows — it cannot decide which");
  console.log("  user to send the SMS code to, so login silently fails.");
}

main();
