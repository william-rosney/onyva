/**
 * The access rules. All Group data is read and written through this module, and nothing else
 * imports the Group tables. Each function takes the caller's user id, and throws `AccessDenied` when
 * the caller may not do this at all. What the present state does not allow has its own error, such
 * as `VotingClosed`, `LastAdmin` or `MemberGone`, for the interface to explain. Only
 * `openInvitation` and `openTakeoverLink` also answer someone who is not signed in. Every rule has
 * an integration test for the allowed and the refused case.
 */
export {
  activityInput,
  allowedChanges,
  cancelActivity,
  ChangeClosed,
  editActivity,
  listActivities,
  proposeActivity,
  readActivity,
  restoreActivity,
  StartsInPast,
  type ActivityChange,
  type ActivityInput,
  type Illustration,
} from "./activities";
export {
  allowsLeaving,
  deleteAccount,
  deleteGroup,
  leaveGroup,
  listGroupsWithoutSuccessor,
} from "./departures";
export { deleteExpiredDemos, openDemoGroup, viewAs } from "./demo-groups";
export {
  createGroup,
  groupInput,
  listGroups,
  listMembers,
  memberName,
  readGroup,
  type GroupInput,
} from "./groups";
export {
  allowsInvitation,
  createInvitation,
  InvitationClosed,
  joinGroup,
  openInvitation,
  readInvitation,
  revokeInvitation,
} from "./invitations";
export { followGroup } from "./live";
export {
  addRepresentedMember,
  allowedMemberChanges,
  LastAdmin,
  MemberGone,
  removeMember,
  setRole,
  type MemberChange,
} from "./members";
export { AccessDenied, type Membership } from "./membership";
export {
  allowsTakeoverLink,
  AlreadyMember,
  createTakeoverLink,
  openTakeoverLink,
  readTakeoverLink,
  revokeTakeoverLink,
  takeOver,
  TakeoverClosed,
} from "./takeover-links";
export { allowedVoters, castVote, VotingClosed, type VoteAnswer } from "./votes";
