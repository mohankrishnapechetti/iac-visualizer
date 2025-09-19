import fetch from 'node-fetch';

export class NotificationIntegration {
  constructor() {
    this.slackWebhookUrl = process.env.SLACK_WEBHOOK_URL;
    this.teamsWebhookUrl = process.env.TEAMS_WEBHOOK_URL;
  }

  async sendSlackNotification(analysisResult, prDetails) {
    if (!this.slackWebhookUrl) {
      console.warn('Slack webhook URL not configured');
      return;
    }

    const message = this.formatSlackMessage(analysisResult, prDetails);

    try {
      const response = await fetch(this.slackWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(message),
      });

      if (!response.ok) {
        throw new Error(`Slack API error: ${response.status}`);
      }

      console.log('Slack notification sent successfully');
    } catch (error) {
      console.error('Failed to send Slack notification:', error);
      throw new Error(`Slack notification failed: ${error.message}`);
    }
  }

  async sendTeamsNotification(analysisResult, prDetails) {
    if (!this.teamsWebhookUrl) {
      console.warn('Teams webhook URL not configured');
      return;
    }

    const message = this.formatTeamsMessage(analysisResult, prDetails);

    try {
      const response = await fetch(this.teamsWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(message),
      });

      if (!response.ok) {
        throw new Error(`Teams API error: ${response.status}`);
      }

      console.log('Teams notification sent successfully');
    } catch (error) {
      console.error('Failed to send Teams notification:', error);
      throw new Error(`Teams notification failed: ${error.message}`);
    }
  }

  formatSlackMessage(analysisResult, prDetails) {
    const { resources, cost_estimate, security_findings } = analysisResult;
    const { repository, pull_request_number, title, author, pr_url } = prDetails;

    let color = 'good';
    if (security_findings && security_findings.some(f => f.severity === 'high')) {
      color = 'danger';
    } else if (security_findings && security_findings.some(f => f.severity === 'medium')) {
      color = 'warning';
    }

    const message = {
      username: 'IaC Architecture Generator',
      icon_emoji: ':building_construction:',
      attachments: [
        {
          color: color,
          title: `Infrastructure Changes in PR #${pull_request_number}`,
          title_link: pr_url,
          fields: [
            {
              title: 'Repository',
              value: repository,
              short: true,
            },
            {
              title: 'Author',
              value: author,
              short: true,
            },
            {
              title: 'PR Title',
              value: title,
              short: false,
            },
          ],
        },
      ],
    };

    if (resources && resources.length > 0) {
      const resourceList = resources
        .slice(0, 10)
        .map(r => `• ${this.getResourceEmoji(r.type)} \`${r.type}.${r.name}\``)
        .join('\n');
      
      message.attachments[0].fields.push({
        title: `Resources (${resources.length})`,
        value: resourceList + (resources.length > 10 ? `\n... and ${resources.length - 10} more` : ''),
        short: false,
      });
    }

    if (cost_estimate && cost_estimate.monthly_total) {
      message.attachments[0].fields.push({
        title: 'Estimated Monthly Cost',
        value: `$${cost_estimate.monthly_total}`,
        short: true,
      });
    }

    if (security_findings && security_findings.length > 0) {
      const highSeverity = security_findings.filter(f => f.severity === 'high').length;
      const mediumSeverity = security_findings.filter(f => f.severity === 'medium').length;
      const lowSeverity = security_findings.filter(f => f.severity === 'low').length;

      let securitySummary = [];
      if (highSeverity > 0) securitySummary.push(`🔴 ${highSeverity} high`);
      if (mediumSeverity > 0) securitySummary.push(`🟡 ${mediumSeverity} medium`);
      if (lowSeverity > 0) securitySummary.push(`🔵 ${lowSeverity} low`);

      message.attachments[0].fields.push({
        title: 'Security Findings',
        value: securitySummary.join(', '),
        short: true,
      });
    }

    return message;
  }

  formatTeamsMessage(analysisResult, prDetails) {
    const { resources, cost_estimate, security_findings } = analysisResult;
    const { repository, pull_request_number, title, author, pr_url } = prDetails;

    let themeColor = '00FF00';
    if (security_findings && security_findings.some(f => f.severity === 'high')) {
      themeColor = 'FF0000';
    } else if (security_findings && security_findings.some(f => f.severity === 'medium')) {
      themeColor = 'FFA500';
    }

    const message = {
      '@type': 'MessageCard',
      '@context': 'http://schema.org/extensions',
      themeColor: themeColor,
      summary: `Infrastructure changes in ${repository} PR #${pull_request_number}`,
      sections: [
        {
          activityTitle: 'Infrastructure Changes Detected',
          activitySubtitle: `Pull Request #${pull_request_number} in ${repository}`,
          activityImage: 'https://github.com/logos/github-mark.png',
          facts: [
            {
              name: 'Author',
              value: author,
            },
            {
              name: 'PR Title',
              value: title,
            },
          ],
          markdown: true,
        },
      ],
      potentialAction: [
        {
          '@type': 'OpenUri',
          name: 'View Pull Request',
          targets: [
            {
              os: 'default',
              uri: pr_url,
            },
          ],
        },
      ],
    };

    if (resources && resources.length > 0) {
      const resourceText = resources
        .slice(0, 10)
        .map(r => `${this.getResourceEmoji(r.type)} **${r.type}.${r.name}**`)
        .join('<br>');

      message.sections[0].facts.push({
        name: `Resources (${resources.length})`,
        value: resourceText + (resources.length > 10 ? `<br>... and ${resources.length - 10} more` : ''),
      });
    }

    if (cost_estimate && cost_estimate.monthly_total) {
      message.sections[0].facts.push({
        name: 'Estimated Monthly Cost',
        value: `$${cost_estimate.monthly_total}`,
      });
    }

    if (security_findings && security_findings.length > 0) {
      const highSeverity = security_findings.filter(f => f.severity === 'high').length;
      const mediumSeverity = security_findings.filter(f => f.severity === 'medium').length;
      const lowSeverity = security_findings.filter(f => f.severity === 'low').length;

      let securityText = [];
      if (highSeverity > 0) securityText.push(`🔴 ${highSeverity} high`);
      if (mediumSeverity > 0) securityText.push(`🟡 ${mediumSeverity} medium`);
      if (lowSeverity > 0) securityText.push(`🔵 ${lowSeverity} low`);

      message.sections[0].facts.push({
        name: 'Security Findings',
        value: securityText.join(', '),
      });

      if (highSeverity > 0) {
        message.sections.push({
          activityTitle: '⚠️ High Priority Security Issues Found',
          text: security_findings
            .filter(f => f.severity === 'high')
            .map(f => `• **${f.title}**: ${f.description}`)
            .join('<br>'),
          markdown: true,
        });
      }
    }

    return message;
  }

  async sendDiscordNotification(analysisResult, prDetails) {
    const discordWebhookUrl = process.env.DISCORD_WEBHOOK_URL;
    if (!discordWebhookUrl) {
      console.warn('Discord webhook URL not configured');
      return;
    }

    const message = this.formatDiscordMessage(analysisResult, prDetails);

    try {
      const response = await fetch(discordWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(message),
      });

      if (!response.ok) {
        throw new Error(`Discord API error: ${response.status}`);
      }

      console.log('Discord notification sent successfully');
    } catch (error) {
      console.error('Failed to send Discord notification:', error);
      throw new Error(`Discord notification failed: ${error.message}`);
    }
  }

  formatDiscordMessage(analysisResult, prDetails) {
    const { resources, cost_estimate, security_findings } = analysisResult;
    const { repository, pull_request_number, title, author, pr_url } = prDetails;

    let color = 65280;
    if (security_findings && security_findings.some(f => f.severity === 'high')) {
      color = 16711680;
    } else if (security_findings && security_findings.some(f => f.severity === 'medium')) {
      color = 16753920;
    }

    const embed = {
      title: `Infrastructure Changes in PR #${pull_request_number}`,
      url: pr_url,
      color: color,
      fields: [
        {
          name: 'Repository',
          value: repository,
          inline: true,
        },
        {
          name: 'Author',
          value: author,
          inline: true,
        },
        {
          name: 'PR Title',
          value: title,
          inline: false,
        },
      ],
      footer: {
        text: 'IaC Architecture Generator',
      },
      timestamp: new Date().toISOString(),
    };

    if (resources && resources.length > 0) {
      const resourceList = resources
        .slice(0, 10)
        .map(r => `${this.getResourceEmoji(r.type)} \`${r.type}.${r.name}\``)
        .join('\n');

      embed.fields.push({
        name: `Resources (${resources.length})`,
        value: resourceList + (resources.length > 10 ? `\n... and ${resources.length - 10} more` : ''),
        inline: false,
      });
    }

    if (cost_estimate && cost_estimate.monthly_total) {
      embed.fields.push({
        name: 'Estimated Monthly Cost',
        value: `$${cost_estimate.monthly_total}`,
        inline: true,
      });
    }

    if (security_findings && security_findings.length > 0) {
      const highSeverity = security_findings.filter(f => f.severity === 'high').length;
      const mediumSeverity = security_findings.filter(f => f.severity === 'medium').length;
      const lowSeverity = security_findings.filter(f => f.severity === 'low').length;

      let securitySummary = [];
      if (highSeverity > 0) securitySummary.push(`🔴 ${highSeverity} high`);
      if (mediumSeverity > 0) securitySummary.push(`🟡 ${mediumSeverity} medium`);
      if (lowSeverity > 0) securitySummary.push(`🔵 ${lowSeverity} low`);

      embed.fields.push({
        name: 'Security Findings',
        value: securitySummary.join(', '),
        inline: true,
      });
    }

    return {
      username: 'IaC Architecture Generator',
      avatar_url: 'https://github.com/logos/github-mark.png',
      embeds: [embed],
    };
  }

  getResourceEmoji(resourceType) {
    const emojiMap = {
      aws_s3_bucket: '🪣',
      aws_lambda_function: '⚡',
      aws_dynamodb_table: '🗄️',
      aws_ec2_instance: '🖥️',
      aws_rds_instance: '🗃️',
      aws_vpc: '🌐',
      aws_security_group: '🔒',
      aws_iam_role: '👤',
      aws_cloudfront_distribution: '🌍',
      aws_api_gateway_rest_api: '🚪',
    };
    return emojiMap[resourceType] || '📦';
  }

  async sendAllNotifications(analysisResult, prDetails) {
    const notifications = [];

    if (this.slackWebhookUrl) {
      notifications.push(this.sendSlackNotification(analysisResult, prDetails));
    }

    if (this.teamsWebhookUrl) {
      notifications.push(this.sendTeamsNotification(analysisResult, prDetails));
    }

    if (process.env.DISCORD_WEBHOOK_URL) {
      notifications.push(this.sendDiscordNotification(analysisResult, prDetails));
    }

    if (notifications.length === 0) {
      console.log('No notification webhooks configured');
      return;
    }

    try {
      await Promise.allSettled(notifications);
      console.log(`Sent notifications to ${notifications.length} channels`);
    } catch (error) {
      console.error('Some notifications failed:', error);
    }
  }
}