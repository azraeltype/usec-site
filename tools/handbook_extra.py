# Two handbook docs from the user's Google Docs (Medical Guide, Gun Sale Guide), in the site's handbook format.
import json
def R(n, t, b=""): return {"n": n, "t": t, "b": b}
def steps(items): return [R(str(i + 1), t, b) for i, (t, b) in enumerate(items)]
def gear(lines): return R("", "Equipment needed", "\n".join("• " + x for x in lines))

medical = {"id": "medical", "title": "Medical guide", "intro": "This handbook covers the emergencies you may face while on duty. Following its steps keeps any civilian or suspect who has been severely injured safe. Each section lists the injury, the equipment needed and the course of treatment.",
  "noteTitle": "Always call EMS", "note": "Contact emergency services the moment something happens. The care in the hospital is better. Stay safe!", "signed": "",
  "sections": [
    {"id": "broken-limbs", "title": "Broken limbs", "rules": [R("", "When to treat", "When a civilian breaks a limb, such as a hand or leg, begin treatment immediately."),
      gear(["Splints and/or immobilizers", "Plaster or fiberglass materials", "Bandages and/or gauze", "Scissors, knives and tweezers", "Pain-soothing medication (e.g. morphine, ibuprofen, acetaminophen)", "Rocks, bricks or boxes to elevate the limb (helps with swelling and healing)", "Cold materials (such as ice)"])] + steps([
      ("Identify the injury", "Find which limb is broken and how severe the injury is."),
      ("Splint the limb", "Splint it to minimize movement and prevent more damage. You may use branches, rolled-up magazines or sticks. Don't move the limb unnecessarily while splinting it."),
      ("Control bleeding", "If there is bleeding, use clean cloth or a sterile dressing and apply pressure until it stops. Elevate the limb if possible to reduce blood flow."),
      ("Ice the injury", "If available, apply an ice pack to reduce swelling and soothe the pain. Limit it to 15–20 minutes to avoid frostbite."),
      ("Reassure them", "Offer support and reassurance to keep the injured person calm."),
      ("Call EMS", "Seek medical help and call EMS for greater care."),
      ("Keep monitoring", "Watch their consciousness, vitals and any change in the injured area, such as more swelling or infection. Give pain relief from the list above only if the person is in a lot of pain.")])},
    {"id": "burns", "title": "Burn injuries", "rules": [R("", "When to treat", "Burns are a common challenge on duty, for example after a car crash or when someone is stuck in a burning house."),
      gear(["Cool, clean water", "Gloves", "Sterile gauze or clean cloth", "Burn gel or ointment", "Sterile burn dressing", "Pain relievers", "Clean scissors and tweezers", "Burn blankets or wraps"])] + steps([
      ("Assess the burn", "Work out if it's minor (first degree) or major (second or third degree), and check for other injuries."),
      ("Make the area safe", "Check it's safe to begin treatment. If needed, move the person away from the source of the burn."),
      ("Cool the burn", "Cool the area with cool, clean water for 10–20 minutes to reduce pain, swelling and tissue damage. Remove clothing or jewelry near the burn unless it's stuck to the skin."),
      ("Cover it", "Cover the burn with a clean, dry cloth or sterile gauze. Avoid adhesive bandages or fluffy cotton, which stick to the burn."),
      ("Elevate", "If possible, elevate the burned area to reduce swelling and pain."),
      ("Pain relief", "Give pain relief if needed (ibuprofen, acetaminophen or morphine)."),
      ("Leave blisters alone", "Don't pop blisters: it causes more pain and infection. Cover them with a sterile dressing."),
      ("Watch for shock", "Signs are pale, clammy skin, a rapid heartbeat, shallow breathing and dizziness. If you suspect shock, lay the person down, elevate their legs and keep them warm with a blanket."),
      ("Call EMS", "Seek medical help and call EMS.")])},
    {"id": "gunshot", "title": "Gunshot wounds", "rules": [R("", "When to treat", "Gunshot wounds are the most common injury in our line of duty, so treat them immediately."),
      gear(["Gloves", "Sterile gauze pads or clean cloth", "Bandages", "Tourniquet", "Hemostatic agents", "Scissors or trauma shears", "Antiseptic solution or wipes", "Saline solution or clean water", "Sterile tweezers"])] + steps([
      ("Ensure safety", "Check the scene is safe for you and the injured person. If there's ongoing danger, such as an active shooter, take cover before helping."),
      ("Call for help", "Call emergency services and give as much information about the situation and the person's condition as you can."),
      ("Assess the situation", "Check where the wounds are and how severe, any other injuries, whether they're conscious and breathing, and any life-threatening bleeding."),
      ("Control bleeding", "Apply direct pressure with sterile gauze or a clean cloth. If severe bleeding won't stop, use a tourniquet as a last resort, closer to the body than the wound."),
      ("Airway, breathing, circulation", "Check their ABCs. If they're not breathing or their heart has stopped, perform CPR."),
      ("Stabilize them", "Lay them down in a comfortable position to keep blood flowing and reduce the risk of shock. Keep them warm with blankets if possible."),
      ("Prevent shock", "Watch for pale or clammy skin, rapid breathing or a weak pulse. If you suspect shock, lay them down, raise their legs slightly and cover them with a blanket."),
      ("Don't remove objects", "Leave bullets or other objects lodged in the wound in place and stabilize the area around them."),
      ("Cover the wound", "Once bleeding is controlled, cover the wound with a clean dressing or sterile gauze."),
      ("Keep them calm", "Reassure them and keep them comfortable while help arrives."),
      ("Brief the medics", "Tell EMS about their condition, the treatment you gave and how they were injured.")])},
    {"id": "heart-attack", "title": "Heart attack", "rules": [R("", "Why it matters", "A heart attack cuts off the blood supply to the heart muscle. Untreated, it can be fatal, so begin treatment before permanent damage happens."),
      gear(["Aspirin: helps prevent blood clots, if they aren't allergic", "Nitroglycerin: if prescribed to them, given as directed", "Oxygen: through a mask or nasal cannula", "AED: life-saving if cardiac arrest happens", "Emergency contact numbers, including EMS", "Blankets or warm clothing", "Comfort and reassurance"])] + steps([
      ("Assess them", "Check if they're responsive and breathing. If they're unresponsive and not breathing normally, start CPR immediately."),
      ("Help them rest", "Have them sit or lie down comfortably to ease the load on the heart."),
      ("Loosen tight clothing", "Loosen collars, ties or other tight clothing to help circulation and breathing."),
      ("Assist with medication", "If they've been prescribed nitroglycerin and have it, help them take it as directed."),
      ("Monitor them", "Keep checking pulse, breathing and consciousness. Watch for worsening chest pain, trouble breathing or passing out."),
      ("Comfort and reassure", "Keep them calm and tell them help is on the way."),
      ("Call EMS", "If you haven't yet, call emergency services and give their condition and location."),
      ("Keep supporting", "Keep monitoring and give basic life support until EMS arrives, then tell responders what you've done.")]) + [
      R("", "If they stop breathing", "If they've lost consciousness and aren't breathing, give mouth-to-mouth or use an oxygen mask, and use the AED if CPR has gone on with no results.")]},
    {"id": "aed", "title": "Using an AED", "rules": steps([
      ("Turn it on", "Most AEDs have a clearly labeled power button. Some turn on when the lid is opened."),
      ("Follow the prompts", "Listen to the AED's voice and visual instructions."),
      ("Expose the chest", "Remove clothing from their chest. Shave heavy chest hair where the pads go if needed."),
      ("Attach the pads", "Place one pad on the upper right chest below the collarbone, the other on the lower left side below the armpit, following the diagrams on the pads."),
      ("Clear them", "Make sure no one is touching them and they aren't lying in water or on metal. Press Analyze."),
      ("Shock if told to", "If the AED finds a shockable rhythm, stand clear and press Shock. Some AEDs shock automatically."),
      ("Resume CPR", "Right after the shock, start CPR again, beginning with chest compressions.")])},
    {"id": "seizures", "title": "Seizures", "rules": [R("", "Why it matters", "Seizures are sudden bursts of electrical activity in the brain. They can be dangerous, so treat the person immediately."),
      gear(["First aid kit (bandages, gauze, tape, scissors, gloves, antiseptic wipes)", "Protective equipment such as padded headgear", "Blanket or clothing to keep them warm afterwards", "Pillows or cushioning", "Rolled-up towels or blankets to support the head or limbs", "Their medical ID, if they have one", "Rescue medication, if prescribed to them", "A watch or timer", "Emergency contact information"])] + steps([
      ("Ensure safety", "Clear the area, remove sharp objects and put something soft under their head."),
      ("Stay calm", "Panicking can make the situation worse."),
      ("Time the seizure", "Note when it started. Medics will want to know."),
      ("Protect them", "Don't restrain them unless they're in immediate danger, like near a road or water. Never put anything in their mouth."),
      ("Position them", "Gently roll them onto their side to keep the airway clear."),
      ("Monitor breathing", "If breathing stops or is difficult after the seizure, be ready to give CPR."),
      ("Comfort them", "Once it ends, speak calmly and tell them they're safe."),
      ("Call EMS when needed", "Call if it lasts over five minutes, they struggle to breathe, they're injured, or they have repeated seizures without waking up."),
      ("Stay with them", "Stay until they're fully alert or help arrives."),
      ("Share what you know", "Tell responders about any known history of seizures or epilepsy.")])},
  ]}

gunsale = {"id": "gun-sale", "title": "Gun sale guide", "intro": "How to conduct a weapons sale for United Security, from starting the deployment to logging the sale.", "noteTitle": "", "note": "",
  "signed": "Afrokid2002x, Division Leader",
  "sections": [
    {"id": "deployment", "title": "Starting a deployment", "rules": [
      R("1.1", "Who starts a deployment", "Deployments are started by supervisors ranked Sergeant or higher. A deployment needs at least 3 people. Everyone meets at one location and prepares there."),
      R("1.2", "Gear and roles", "In line with policy 3.0, operators wear a mix of marked and semi-marked gear. Two operators are weapons handlers: they ride in a van to a discreet location on the map and help with operational security. Another operator is the dealer."),
      R("1.3", "The dealer", "The dealer finds ideal buyers and offers them firearms. They pick up the buyer, talk with them and negotiate the sale of USEC firearms.")]},
    {"id": "clients", "title": "Dealing with clients and closing the sale", "rules": [
      R("2.1", "Make the offer", "After picking up the client and bringing them to a set location, tell them what equipment United Security offers. Check the inventory on the website first so you only offer what we have."),
      R("2.2", "Out of stock", "If something isn't available, don't offer it unless they ask. Then tell them it's unavailable and put in an order for them."),
      R("2.3", "Payment first", "The client brings the money. Only hand over equipment after you've received payment."),
      R("2.4", "Drop-off", "Once they've paid and have their equipment, the dealer drops them off where they were picked up. The sale is finished.")]},
    {"id": "logging", "title": "Logging", "rules": [
      R("3.1", "Why we log", "Logging our inventory and sales shows inspectors we're active, keeps track of the firearms we have, and shows how much we've made from sales."),
      R("3.2", "Who logs", "The deployment leader, or whoever started the deployment ping in #deployments, logs the sale."),
      R("3.3", "Tell High Command", "Bring every sale to High Command's attention: the members involved on both sides and which firearms were sold, so command can check it's logged properly on the website and in the Civilian Operations server.")]},
  ]}

EXTRA = [medical, gunsale]
if __name__ == "__main__":
    print(json.dumps(EXTRA))
