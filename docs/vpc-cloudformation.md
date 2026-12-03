# Re-create the SRCA VPC

The [CloudFormation template](../infrastructure/vpc.yaml) creates a **new**
VPC in the account and Region where it is deployed. It does not import, modify,
or migrate the existing site. It models the current site's foundational
network; it does not recreate every default subnet or unrelated security group
in the current VPC.

It creates `172.31.0.0/16` with two public subnets (`172.31.0.0/20` and
`172.31.80.0/20`) in two available Availability Zones, an internet gateway,
a public route table and associations. These ranges do not overlap
`10.10.0.0/16`. The existing site has no NAT gateway, so this template has
none. Instances launched in these subnets can receive public IPv4 addresses;
security groups still control inbound access. This is not a private-subnet
architecture.

The stack also creates security groups for database clients, the PostgreSQL
database, and an optional Systems Manager tunnel host. The database accepts
port 5432 only from those two client groups. Beanstalk normally creates its
own load balancer and instance security groups; this template does not duplicate
them. The tunnel group allows outbound HTTPS and PostgreSQL to the database
group. It deliberately omits the existing tunnel group's self-referencing
inbound rule, which is not needed to initiate a database tunnel.

## Deploy in another account

1. Choose an AWS Region with at least two available Availability Zones. Check
   that `172.31.0.0/16` does not overlap networks that will connect to this VPC;
   the fixed range also keeps the course's `10.10.0.0/16` exclusion intact.
2. In **AWS CloudFormation**, choose **Create stack**, upload
   `infrastructure/vpc.yaml`, enter a stack name, and create the stack. Or run:

   ```bash
   aws cloudformation deploy --stack-name srca-network \
     --template-file infrastructure/vpc.yaml --region us-east-1
   ```

3. Once the stack is complete, use its **Outputs** to select the VPC and both
   public subnets for a new load-balanced Beanstalk environment. Enable public
   IP assignment for application instances. Attach the output database-client
   security group **in addition to** the Beanstalk-managed instance group.
4. Create the Aurora PostgreSQL database separately, select the new VPC and
   suitable subnets, attach the output database security group, and leave
   public database access disabled. Configure the application, Secrets Manager,
   IAM permissions, HTTPS certificate, listeners, and custom DNS separately.
   If using a tunnel host, attach the tunnel security group and configure its
   Systems Manager access separately.

The template alone does not deploy a working website. Creating a second
environment and database may incur AWS charges. Deleting the network stack
after attaching other resources can fail until those dependencies are removed;
plan changes carefully because replacing network resources can disrupt a site.

Availability Zone names can map to different physical zones in different AWS
accounts; the template chooses the first two available in the target account.
Review the architecture and address ranges before connecting it to other
networks, including VPNs.
