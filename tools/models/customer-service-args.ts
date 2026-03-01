export interface GetCustomerArgs {
  email: string;
}

export interface UpdateCustomerArgs {
  oldEmail: string;
  newEmail?: string;
  name?: string;
  isRefunded?: boolean;
  refundReason?: string;
}

export interface IssueRefundArgs {
  email: string;
  reason: string;
}

export type CustomerServiceArgs = GetCustomerArgs | UpdateCustomerArgs | IssueRefundArgs;
