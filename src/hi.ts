/** Hindi for every English text in the app. The keys are the texts themselves, so a missing one fails the type check. */
export const hi = {
  // Navigation and shared words
  'Main': 'मुख्य', 'Home': 'होम', 'Spends': 'खर्च', 'Udhaar': 'उधार', 'Stats': 'आँकड़े', 'Settings': 'सेटिंग्स', 'Recurring': 'दोहराने वाले',
  'Add': 'जोड़ें', 'Edit': 'बदलें', 'Save': 'सेव करें', 'Delete': 'हटाएँ', 'Stop': 'बंद करें', 'Close': 'बंद करें', 'Cancel': 'रद्द करें', 'Change': 'बदलें',
  'Expense': 'खर्च', 'Income': 'आमदनी', 'Spent': 'खर्च', 'All': 'सब', 'Type': 'प्रकार', 'Date': 'तारीख', 'Time': 'समय', 'Note': 'नोट', 'Name': 'नाम',
  'Amount': 'रकम', 'Amount (optional)': 'रकम (ज़रूरी नहीं)', 'Optional': 'ज़रूरी नहीं', 'Next date': 'अगली तारीख', 'Category': 'कैटेगरी',
  'Subcategory, optional': 'सब-कैटेगरी, ज़रूरी नहीं', 'Choose a category': 'कैटेगरी चुनें', 'Repeat': 'दोहराएँ', 'Repeats': 'दोहराता है',
  'Does not repeat': 'एक ही बार', 'Every week': 'हर हफ़्ते', 'Every month': 'हर महीने', 'Every year': 'हर साल',
  'Previous month': 'पिछला महीना', 'Next month': 'अगला महीना', 'Today': 'आज', 'today': 'आज', 'Yesterday': 'कल',
  'Enter an amount above 0, like 250 or 99.50': '0 से ज़्यादा रकम लिखें, जैसे 250 या 99.50',
  'Could not save. Please try again.': 'सेव नहीं हो पाया। फिर कोशिश करें।',

  // Adding and listing spends
  'Add expense or income': 'खर्च या आमदनी जोड़ें', 'Add transaction': 'नई एंट्री', 'Edit transaction': 'एंट्री बदलें', 'Delete this transaction?': 'यह एंट्री हटाएँ?',
  'Optional, like chai or petrol': 'ज़रूरी नहीं, जैसे चाय या पेट्रोल', 'Like rent or Netflix': 'जैसे किराया या Netflix',
  'Search all months': 'सभी महीनों में खोजें', 'View': 'दिखाने का तरीका', 'List': 'सूची', 'Calendar': 'कैलेंडर', 'Show': 'दिखाएँ', 'Transactions': 'एंट्रियाँ',
  'Nothing matches “{query}”': '“{query}” से कुछ नहीं मिला', 'Nothing for {day}': '{day}: कोई एंट्री नहीं', 'Nothing in this month': 'इस महीने कोई एंट्री नहीं', 'Add for {day}': '{day} की एंट्री जोड़ें',
  'Days of the month': 'महीने के दिन', '{date}: spent {spent}, income {income}': '{date}: खर्च {spent}, आमदनी {income}',
  'Income that day. Stronger colour means more spent.': 'उस दिन आमदनी हुई। जितना गहरा रंग, उतना ज़्यादा खर्च।',

  // Home
  'Quick add, for example chai 20': 'जल्दी जोड़ें, जैसे चाय 20', 'Quick add: chai 20': 'जल्दी जोड़ें: चाय 20', 'Added {amount} in {category}': '{category} में {amount} जोड़ा',
  'Spent in {month}': '{month} में खर्च', '{amount} left of {budget} budget': '{budget} के बजट में {amount} बाकी', '{amount} over your {budget} budget': '{budget} के बजट से {amount} ज़्यादा',
  'Set a monthly budget': 'महीने का बजट तय करें', 'Income this month': 'इस महीने की आमदनी', 'You will get': 'आपको मिलेंगे', 'You owe': 'आपको देने हैं',
  'Udhaar due': 'उधार की तारीख', 'to get': 'लेने हैं', 'to pay': 'देने हैं', 'Category budgets': 'कैटेगरी बजट',
  '{amount} over of {budget}': '{budget} से {amount} ज़्यादा', '{amount} left of {budget}': '{budget} में से {amount} बाकी',
  'Recent': 'हाल के', 'See all': 'सब देखें', 'No spends yet': 'अभी कोई खर्च नहीं', 'Type “chai 20” above, or tap + to add your first expense.': 'ऊपर “चाय 20” लिखें, या पहला खर्च जोड़ने के लिए + दबाएँ।',

  // Stats
  'under 1%': '1% से कम', 'Saved': 'बचत', 'Overspent': 'ज़्यादा खर्च', 'Last six months. Choose a month to see its figures.': 'पिछले छह महीने। किसी महीने का हिसाब देखने के लिए उसे चुनें।',
  'Show as table': 'तालिका में देखें', 'Month': 'महीना', 'Where it went': 'पैसा कहाँ गया', 'No spends in this month': 'इस महीने कोई खर्च नहीं',

  // Recurring
  'Back to Spends': 'खर्च पर वापस', 'next {date}': 'अगली {date}', 'Rent, EMI, Netflix, salary': 'किराया, EMI, Netflix, सैलरी',
  'Add it once. Spendly records it on its date, the next time you open the app.': 'एक बार जोड़ें। तारीख आने के बाद ऐप खोलते ही Spendly इसे खुद लिख देगा।',
  'Add recurring': 'दोहराने वाला जोड़ें', 'Edit recurring': 'दोहराने वाला बदलें', 'Stop this recurring entry? Past entries stay.': 'इसे दोहराना बंद करें? पुरानी एंट्रियाँ रहेंगी।',

  // Udhaar
  'I gave': 'मैंने दिए', 'I received': 'मुझे मिले', 'You gave': 'आपने दिए', 'You received': 'आपको मिले', 'owes you': 'लेने हैं', 'you owe': 'देने हैं', 'settled': 'हिसाब बराबर',
  'Gave {gave} · Received {got}': 'दिए {gave} · मिले {got}', 'Add person': 'व्यक्ति जोड़ें', 'Edit person': 'जानकारी बदलें', 'Who did you lend money to?': 'आपने किसे पैसे दिए हैं?',
  'Add a person, then record what you gave and what came back. The balance is worked out for you.': 'व्यक्ति जोड़ें, फिर लिखें कि कितना दिया और कितना वापस आया। बाकी का हिसाब अपने आप हो जाएगा।',
  'Delete {name} and their whole history? This cannot be undone.': '{name} और उनका पूरा हिसाब हटाएँ? यह वापस नहीं आएगा।',
  'Phone (optional, for WhatsApp reminders)': 'फ़ोन (ज़रूरी नहीं, WhatsApp पर याद दिलाने के लिए)', 'Direction': 'दिए या मिले', 'They return by': 'वे कब तक लौटाएँगे', 'You return by': 'आप कब तक लौटाएँगे',
  'Edit entry': 'एंट्री बदलें', 'Delete this entry?': 'यह एंट्री हटाएँ?', 'This person is no longer here': 'यह व्यक्ति अब सूची में नहीं है', 'Back to Udhaar': 'उधार पर वापस',
  'Still to come back': 'अभी वापस आने हैं', 'You owe them': 'आपको देने हैं', 'All settled': 'हिसाब बराबर', '{amount} is {when}': '{amount} · {when}', 'Next payment {when}': 'अगला भुगतान: {when}',
  'Settle full amount': 'पूरा हिसाब बराबर करें', 'Remind on WhatsApp': 'WhatsApp पर याद दिलाएँ', 'History': 'पुराना हिसाब', 'Share statement': 'हिसाब भेजें',
  'Return by {date}': '{date} तक लौटाना है', 'you owed {amount}': 'आपको देने थे {amount}', 'balance {amount}': 'बाकी {amount}', 'No entries yet': 'अभी कोई एंट्री नहीं',
  '1 day late': '1 दिन लेट', '{n} days late': '{n} दिन लेट', 'due today': 'आज की तारीख है', 'due tomorrow': 'कल की तारीख है', 'due in {n} days': '{n} दिन में', 'due {date}': '{date} तक',
  'Hi {name}, a small reminder: {amount} is still pending from the money I gave you.': 'नमस्ते {name}, याद दिलाना था: मैंने जो पैसे दिए थे, उनमें से {amount} अभी बाकी हैं।',
  'It was due on {date}.': 'इन्हें {date} तक लौटाना था।', 'It is due on {date}.': 'इन्हें {date} तक लौटाना है।', 'Thanks!': 'धन्यवाद!',
  'Every entry with {name}, with notes and the balance. {name} will be able to read the notes.': '{name} के साथ की हर एंट्री, नोट और बाकी रकम के साथ। {name} ये नोट पढ़ पाएँगे।',
  'Could not make the statement. Please try again.': 'हिसाब की फ़ाइल नहीं बन पाई। फिर कोशिश करें।', 'Image': 'फ़ोटो',
  'Account statement': 'खाते का हिसाब', '{name} has to pay': '{name} को देने हैं', 'To be paid to {name}': '{name} को मिलने हैं', 'Due {date}': '{date} तक',
  'Given {amount}': 'दिए {amount}', 'Received {amount}': 'मिले {amount}', 'Given': 'दिए', 'Received': 'मिले', 'Balance': 'बाकी', 'Made with Spendly': 'Spendly से बनाया', 'Page {n} of {total}': 'पेज {n} / {total}',

  // Categories
  'Categories': 'कैटेगरी', 'Back to Settings': 'सेटिंग्स पर वापस', 'Category type': 'कैटेगरी का प्रकार', 'a month': 'हर महीने', 'Add category': 'कैटेगरी जोड़ें', 'Edit category': 'कैटेगरी बदलें',
  'Add subcategory in {name}': '{name} में सब-कैटेगरी जोड़ें', 'Edit subcategory in {name}': '{name} की सब-कैटेगरी बदलें', 'Monthly budget (optional)': 'महीने का बजट (ज़रूरी नहीं)',
  'Subcategories': 'सब-कैटेगरी', 'Add subcategory': 'सब-कैटेगरी जोड़ें', 'Icon': 'आइकन', 'Enter a budget like 2000, or leave it empty': 'बजट लिखें, जैसे 2000, या खाली छोड़ दें',
  'Delete {name}?': '{name} हटाएँ?', 'Delete {name} and its subcategories?': '{name} और उसकी सब-कैटेगरी हटाएँ?',
  "{name} is used by 1 entry, so it can't be deleted.": '{name} 1 एंट्री में है, इसलिए नहीं हट सकती।', "{name} is used by {n} entries, so it can't be deleted.": '{name} {n} एंट्रियों में है, इसलिए नहीं हट सकती।',

  // Settings
  'Back to Home': 'होम पर वापस', 'Monthly budget': 'महीने का बजट', 'Budget removed': 'बजट हटा दिया', 'Budget saved': 'बजट सेव हो गया', 'Enter an amount like 20000': 'रकम लिखें, जैसे 20000',
  'Appearance': 'रंग-रूप', 'Theme': 'थीम', 'Auto': 'ऑटो', 'Light': 'लाइट', 'Dark': 'डार्क', 'Categories and budgets': 'कैटेगरी और बजट', 'Subcategories, icons, monthly limits': 'सब-कैटेगरी, आइकन, महीने की सीमा',
  'Rent, EMI, subscriptions, salary': 'किराया, EMI, सब्सक्रिप्शन, सैलरी', 'Region and language': 'देश और भाषा', 'Language': 'भाषा', 'Country': 'देश',
  'Sets the currency and formats below, and the country code for WhatsApp reminders.': 'इससे नीचे की करेंसी और फ़ॉर्मैट, और WhatsApp के लिए देश का कोड तय होता है।',
  'Currency': 'करेंसी', 'Changes the symbol only. Your amounts are not converted.': 'सिर्फ़ चिह्न बदलता है। आपकी रकम बदली नहीं जाती।', 'Numbers': 'संख्या',
  'Backup': 'बैकअप', 'Your data lives only on this device. Save a backup file now and then, and before changing phones.': 'आपका हिसाब सिर्फ़ इसी डिवाइस पर है। बीच-बीच में, और फ़ोन बदलने से पहले, बैकअप फ़ाइल सेव करें।',
  'Save backup': 'बैकअप सेव करें', 'Restore': 'वापस लाएँ', 'Export spends to Excel (CSV)': 'खर्च Excel में निकालें (CSV)', 'Replace everything in the app with this backup?': 'ऐप का सारा हिसाब हटाकर यह बैकअप लगाएँ?',
  'Backup restored.': 'बैकअप वापस आ गया।', 'Could not restore this file.': 'यह फ़ाइल वापस नहीं लाई जा सकी।', 'This is not a valid Spendly backup file.': 'यह Spendly की सही बैकअप फ़ाइल नहीं है।',

  // Import
  'Import': 'इम्पोर्ट',
  'Add spends or udhaar from a CSV file: from Cashew, a bank statement, or your own Excel sheet. It needs a Date and an Amount column. For udhaar, also Person and Type (gave or got).':
    'CSV फ़ाइल से खर्च या उधार जोड़ें: Cashew, बैंक स्टेटमेंट या अपनी Excel शीट से। उसमें Date और Amount कॉलम होने चाहिए। उधार के लिए Person और Type (gave या got) भी।',
  'Choose CSV file': 'CSV फ़ाइल चुनें', 'Could not read this file.': 'यह फ़ाइल पढ़ी नहीं जा सकी।', 'Undo import': 'इम्पोर्ट वापस लें', 'Import undone.': 'इम्पोर्ट वापस ले लिया।',
  '1 entry added.': '1 एंट्री जुड़ गई।', '{n} entries added.': '{n} एंट्रियाँ जुड़ गईं।', 'Import udhaar': 'उधार इम्पोर्ट करें', 'Import spends': 'खर्च इम्पोर्ट करें',
  '1 new entry': '1 नई एंट्री', '{n} new entries': '{n} नई एंट्रियाँ', '{from} to {to}': '{from} से {to}', 'First few, to check': 'जाँचने के लिए पहली कुछ', 'No note': 'बिना नोट', 'Nothing new to add': 'जोड़ने के लिए कुछ नया नहीं',
  'New people: {list}': 'नए लोग: {list}', 'New categories: {list}': 'नई कैटेगरी: {list}', '{list} and {n} more': '{list} और {n} और', '{n} already in the app, left out': '{n} पहले से ऐप में हैं, छोड़ दीं',
  '{n} left out, {why} (row {list})': '{n} छोड़ दीं, {why} (पंक्ति {list})', 'no clear date': 'तारीख साफ़ नहीं', 'no clear amount': 'रकम साफ़ नहीं', 'date is in the future': 'तारीख आगे की है', 'no name': 'नाम नहीं है',
  'type is not clear': 'प्रकार साफ़ नहीं', 'money lent or borrowed': 'उधार का लेन-देन',
  'Could not find a Date and an Amount column. The first row should name the columns.': 'Date और Amount कॉलम नहीं मिले। पहली पंक्ति में कॉलम के नाम होने चाहिए।',
  'This is an Excel or PDF file. Open it and save it as CSV first, then import that.': 'यह Excel या PDF फ़ाइल है। पहले इसे खोलकर CSV में सेव करें, फिर वह फ़ाइल चुनें।',
}

/** Names of the categories the app starts with. Ones a person made or renamed are shown as written. */
export const hiCategories: Record<string, string> = {
  'Food': 'खाना', 'Chai & snacks': 'चाय-नाश्ता', 'Restaurant': 'रेस्टोरेंट', 'Online order': 'ऑनलाइन ऑर्डर', 'Groceries': 'राशन', 'Vegetables & fruit': 'सब्ज़ी-फल', 'Milk': 'दूध', 'Kirana': 'किराना',
  'Travel': 'सफ़र', 'Petrol': 'पेट्रोल', 'Auto & cab': 'ऑटो-कैब', 'Bus & train': 'बस-ट्रेन', 'Shopping': 'ख़रीदारी', 'Clothes': 'कपड़े', 'Electronics': 'इलेक्ट्रॉनिक्स',
  'Bills': 'बिल', 'Electricity': 'बिजली', 'Mobile & internet': 'मोबाइल-इंटरनेट', 'Gas': 'गैस', 'EMI': 'EMI', 'Rent': 'किराया', 'Health': 'सेहत', 'Medicine': 'दवा', 'Doctor': 'डॉक्टर',
  'Fun': 'मनोरंजन', 'Movies': 'फ़िल्में', 'Subscriptions': 'सब्सक्रिप्शन', 'Trips': 'यात्रा', 'Education': 'पढ़ाई', 'Fees': 'फ़ीस', 'Books': 'किताबें', 'Other': 'अन्य',
  'Salary': 'सैलरी', 'Business': 'कारोबार', 'Gift': 'तोहफ़ा',
}
