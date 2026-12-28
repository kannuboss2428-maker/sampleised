import {
  auth, db, storage,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  collection, addDoc, serverTimestamp,
  ref, uploadBytes, getDownloadURL
} from "./firebase.js";

const $ = (id) => document.getElementById(id);

let confirmationResult = null;
let recaptchaVerifier = null;
let verifiedUser = null;

const statusBox = $("status");

function showStatus(message, isError = false) {
  statusBox.textContent = message;
  statusBox.style.color = isError ? "#b00020" : "#176b25";
}

function getNames() {
  return $("names").value
    .split("\n")
    .map(name => name.trim())
    .filter(Boolean);
}

function createRecaptcha() {
  if (recaptchaVerifier) return;

  recaptchaVerifier = new RecaptchaVerifier(
    auth,
    "recaptcha-container",
    {
      size: "normal"
    }
  );
}

$("sendOtpBtn").addEventListener("click", async () => {
  try {
    const phone = $("phone").value.trim();

    if (!/^[6-9]\d{9}$/.test(phone)) {
      return showStatus("सही 10 अंकों का भारतीय मोबाइल नंबर लिखें।", true);
    }

    const names = getNames();

    if (names.length === 0) {
      return showStatus("कम से कम एक यात्री का नाम लिखें।", true);
    }

    if ($("bookingType").value === "single" && names.length !== 1) {
      return showStatus("Single Booking में केवल एक नाम लिखें।", true);
    }

    if (names.length > 20) {
      return showStatus("एक Group में अधिकतम 20 यात्री जोड़ें।", true);
    }

    if (!$("address").value.trim()) {
      return showStatus("पूरा पता लिखना जरूरी है।", true);
    }

    const photo = $("photo").files[0];

    if (!photo) {
      return showStatus("यात्री का फोटो चुनें।", true);
    }

    if (!photo.type.startsWith("image/") || photo.size > 5 * 1024 * 1024) {
      return showStatus("फोटो JPG/PNG होना चाहिए और 5 MB से कम होना चाहिए।", true);
    }

    $("sendOtpBtn").disabled = true;
    showStatus("OTP भेजा जा रहा है...");

    createRecaptcha();

    const appVerifier = await recaptchaVerifier.render();

    confirmationResult = await signInWithPhoneNumber(
      auth,
      "+91" + phone,
      recaptchaVerifier
    );

    $("otpArea").classList.remove("hidden");
    showStatus("OTP भेज दिया गया है। अपना SMS चेक करें।");
  } catch (error) {
    console.error(error);
    showStatus("OTP नहीं भेजा जा सका: " + error.message, true);

    $("sendOtpBtn").disabled = false;

    if (recaptchaVerifier) {
      try {
        recaptchaVerifier.clear();
      } catch (_) {}
      recaptchaVerifier = null;
    }
  }
});

$("verifyOtpBtn").addEventListener("click", async () => {
  try {
    const otp = $("otp").value.trim();

    if (!/^\d{6}$/.test(otp)) {
      return showStatus("6 अंकों का सही OTP लिखें।", true);
    }

    $("verifyOtpBtn").disabled = true;
    showStatus("OTP Verify हो रहा है...");

    const result = await confirmationResult.confirm(otp);
    verifiedUser = result.user;

    await saveRegistration();
  } catch (error) {
    console.error(error);
    showStatus("OTP गलत है या Verify नहीं हुआ: " + error.message, true);
    $("verifyOtpBtn").disabled = false;
  }
});

async function saveRegistration() {
  try {
    const names = getNames();
    const phone = $("phone").value.trim();
    const address = $("address").value.trim();
    const photo = $("photo").files[0];
    const groupId = crypto.randomUUID();

    showStatus("फोटो और रजिस्ट्रेशन Firebase में सेव हो रहे हैं...");

    const safePhotoName = photo.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const photoPath = `pilgrimPhotos/${verifiedUser.uid}/${groupId}/${Date.now()}_${safePhotoName}`;

    const photoRef = ref(storage, photoPath);

    await uploadBytes(photoRef, photo, {
      contentType: photo.type
    });

    const photoUrl = await getDownloadURL(photoRef);

    const createdPassengers = [];

    for (const name of names) {
      const booking = {
        tripId: "SHYAM-2027",
        groupId,
        bookingType: $("bookingType").value,
        name,
        phone,
        address,
        photoUrl,
        photoPath,
        busNumber: null,
        status: "registered",
        outboundBoarding: false,
        returnBoarding: false,
        createdByUid: verifiedUser.uid,
        createdAt: serverTimestamp()
      };

      const docRef = await addDoc(collection(db, "bookings"), booking);

      createdPassengers.push({
        id: docRef.id,
        name
      });
    }

    $("registrationForm").classList.add("hidden");
    $("result").classList.remove("hidden");

    $("resultMessage").textContent =
      `${createdPassengers.length} यात्री सफलतापूर्वक रजिस्टर हो गए। Group ID: ${groupId}`;

    const qrResults = $("qrResults");
    qrResults.innerHTML = "";

    for (const passenger of createdPassengers) {
      const card = document.createElement("div");
      card.className = "qr-card";

      const heading = document.createElement("h3");
      heading.textContent = passenger.name;
      card.appendChild(heading);

      const pair = document.createElement("div");
      pair.className = "qr-pair";

      const outbound = document.createElement("div");
      outbound.className = "qr-item";
      const outboundTitle = document.createElement("strong");
      outboundTitle.textContent = "जाते समय बस Boarding";
      const outboundQr = document.createElement("div");
      outbound.append(outboundTitle, outboundQr);

      const returning = document.createElement("div");
      returning.className = "qr-item";
      const returnTitle = document.createElement("strong");
      returnTitle.textContent = "दर्शन के बाद वापसी Boarding";
      const returnQr = document.createElement("div");
      returning.append(returnTitle, returnQr);

      pair.append(outbound, returning);
      card.appendChild(pair);
      qrResults.appendChild(card);

      const outboundData = JSON.stringify({
        tripId: "SHYAM-2027",
        bookingId: passenger.id,
        stage: "OUTBOUND"
      });

      const returnData = JSON.stringify({
        tripId: "SHYAM-2027",
        bookingId: passenger.id,
        stage: "RETURN"
      });

      new QRCode(outboundQr, {
        text: outboundData,
        width: 150,
        height: 150
      });

      new QRCode(returnQr, {
        text: returnData,
        width: 150,
        height: 150
      });
    }

    showStatus("रजिस्ट्रेशन पूरा हो गया। अपने दोनों QR Code सुरक्षित रखें।");
  } catch (error) {
    console.error(error);
    showStatus(
      "रजिस्ट्रेशन सेव नहीं हुआ: " + error.message +
      " कृपया Admin से संपर्क करें।",
      true
    );
    $("verifyOtpBtn").disabled = false;
  }
}