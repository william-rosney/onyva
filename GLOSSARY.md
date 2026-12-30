# Onyva

An application where a group of people propose activities on a shared calendar and tell each other who is coming.

## Language

**Group**:
A set of people who plan activities together, isolated from every other Group.
_Avoid_: Family, team, workspace, trip

**Member**:
A person who belongs to a Group.
_Avoid_: User (when speaking of their place in a Group), participant

**Admin**:
A Member who also manages the Group itself: its Members, its Invitation and every Activity. The role is held per Group.
_Avoid_: Owner, organizer

**Invitation**:
The means by which a person who is not yet in a Group becomes a Member of it.

**Activity**:
Something a Member proposes that the Group do at a given date and time. It may also say when it ends.
_Avoid_: Event, outing

**Calendar**:
The single shared view of all of a Group's Activities.
_Avoid_: Agenda, planner, schedule

**Vote**:
A Member's answer (yes, no or maybe) to whether they are coming to an Activity. It never decides whether the Activity takes place.
_Avoid_: RSVP, participation, poll

**Cancelled**:
The state of an Activity that will no longer take place but stays visible on the Calendar. It can be restored until its start time.
_Avoid_: Deleted, removed

**Represented Member**:
A Member with no account of their own, added by an Admin who casts their Votes for them. If the person signs up later, they take over that place and its Votes.
_Avoid_: Guest, proxy, offline member

**Takeover Link**:
The means by which one person takes over the place of a given Represented Member. It works once.
_Avoid_: Claim link, Invitation (which brings in new Members)

**Former Member**:
Someone who has left a Group, or was removed from it, but whose Activities remain on its Calendar.

**Demo Group**:
A temporary Group filled with fictional Members and Activities, created for a single visitor and invisible to everyone else.
_Avoid_: Sandbox, sample data
